export interface StackFile {
  id: string;
  filename: string;
  language: string;
  description: string;
  content: string;
}

export const BLENDER_MCP_STACK: StackFile[] = [
  {
    id: 'dockerfile',
    filename: 'Dockerfile',
    language: 'dockerfile',
    description: 'Imagem Ubuntu com Blender 4.2 LTS headless, uv e servidor blender-mcp instalado.',
    content: `FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive \\
    BLENDER_VERSION=4.2.3 \\
    BLENDER_MAJOR=4.2 \\
    PATH="/opt/blender:/root/.local/bin:\${PATH}"

RUN apt-get update && apt-get install -y --no-install-recommends \\
    ca-certificates \\
    curl \\
    xz-utils \\
    libx11-6 libx11-xcb1 libxi6 libxxf86vm1 \\
    libxfixes3 libxrender1 libgl1 libglu1-mesa \\
    libsm6 libice6 libxkbcommon0 \\
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL "https://download.blender.org/release/Blender\${BLENDER_MAJOR}/blender-\${BLENDER_VERSION}-linux-x64.tar.xz" -o /tmp/blender.tar.xz \\
    && mkdir -p /opt/blender \\
    && tar -xf /tmp/blender.tar.xz -C /opt/blender --strip-components=1 \\
    && rm /tmp/blender.tar.xz

RUN curl -LsSf https://astral.sh/uv/install.sh | sh \\
    && uv tool install blender-mcp

WORKDIR /workspace
COPY generate_die_bpy.py /workspace/generate_die_bpy.py
RUN mkdir -p /output

EXPOSE 9876

CMD ["sh", "-c", "blender --background --python /workspace/generate_die_bpy.py && uvx blender-mcp"]`,
  },
  {
    id: 'compose',
    filename: 'docker-compose.yml',
    language: 'yaml',
    description: 'Orquestra o contêiner Blender + MCP com volume ./output para extrair o .glb gerado.',
    content: `services:
  blender-mcp:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: blender-mcp-studio
    ports:
      - "9876:9876"
    volumes:
      - ./output:/output
    stdin_open: true
    tty: true`,
  },
  {
    id: 'bpy',
    filename: 'generate_die_bpy.py',
    language: 'python',
    description: 'Script bpy do Blender que modela o dado chanfrado com 21 pinos e exporta dado_3d.glb.',
    content: `import bpy

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def create_die_material(name, base_color, roughness=0.22, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.85
    return mat

def create_rounded_die():
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0, 0, 1.0))
    die = bpy.context.active_object
    die.name = "Dado_3D"
    bevel = die.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = 0.18
    bevel.segments = 5
    bpy.ops.object.modifier_apply(modifier="Bevel")
    bpy.ops.object.shade_smooth()
    return die

def add_pips(die, pip_mat, ace_mat):
    pip_coords_2d = {
        1: [(0.0, 0.0)],
        2: [(-0.48, -0.48), (0.48, 0.48)],
        3: [(-0.48, -0.48), (0.0, 0.0), (0.48, 0.48)],
        4: [(-0.48, -0.48), (0.48, -0.48), (-0.48, 0.48), (0.48, 0.48)],
        5: [(-0.48, -0.48), (0.48, -0.48), (0.0, 0.0), (-0.48, 0.48), (0.48, 0.48)],
        6: [(-0.48, -0.52), (0.48, -0.52), (-0.48, 0.0), (0.48, 0.0), (-0.48, 0.52), (0.48, 0.52)],
    }
    faces = [
        (1, (0, 0, 1), (1, 0, 0), (0, 1, 0)),
        (6, (0, 0, -1), (1, 0, 0), (0, -1, 0)),
        (2, (0, -1, 0), (1, 0, 0), (0, 0, 1)),
        (5, (0, 1, 0), (-1, 0, 0), (0, 0, 1)),
        (3, (1, 0, 0), (0, 1, 0), (0, 0, 1)),
        (4, (-1, 0, 0), (0, -1, 0), (0, 0, 1)),
    ]
    center = (0.0, 0.0, 1.0)
    for value, normal, u_axis, v_axis in faces:
        radius = 0.21 if value == 1 else 0.145
        for u, v in pip_coords_2d[value]:
            px = center[0] + normal[0] * 0.995 + u_axis[0] * u + v_axis[0] * v
            py = center[1] + normal[1] * 0.995 + u_axis[1] * u + v_axis[1] * v
            pz = center[2] + normal[2] * 0.995 + u_axis[2] * u + v_axis[2] * v
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=radius, location=(px, py, pz))
            pip = bpy.context.active_object
            pip.data.materials.append(ace_mat if value == 1 else pip_mat)
            pip.parent = die

def main():
    clear_scene()
    body_mat = create_die_material("MarfimPolido", (0.94, 0.91, 0.85, 1.0), roughness=0.20)
    pip_mat = create_die_material("ObsidianaPino", (0.04, 0.05, 0.07, 1.0), roughness=0.32)
    ace_mat = create_die_material("CarmimAs", (0.68, 0.08, 0.10, 1.0), roughness=0.24)
    die = create_rounded_die()
    die.data.materials.append(body_mat)
    add_pips(die, pip_mat, ace_mat)
    bpy.ops.export_scene.gltf(filepath="/output/dado_3d.glb", export_format="GLB")

if __name__ == "__main__":
    main()`,
  },
  {
    id: 'mcp',
    filename: 'mcp_config.json',
    language: 'json',
    description: 'Configuração de cliente MCP para acoplar o servidor blender-mcp dentro do contêiner.',
    content: `{
  "mcpServers": {
    "blender": {
      "command": "docker",
      "args": ["exec", "-i", "blender-mcp-studio", "uvx", "blender-mcp"]
    }
  }
}`,
  },
];
