import math
import bpy
import bmesh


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
    bevel.limit_method = "NONE"
    bpy.ops.object.modifier_apply(modifier="Bevel")

    bpy.ops.object.shade_smooth()
    return die


def add_pips(die, pip_mat, ace_mat):
    # Mapeamento padrão: faces opostas somam 7
    pip_coords_2d = {
        1: [(0.0, 0.0)],
        2: [(-0.48, -0.48), (0.48, 0.48)],
        3: [(-0.48, -0.48), (0.0, 0.0), (0.48, 0.48)],
        4: [(-0.48, -0.48), (0.48, -0.48), (-0.48, 0.48), (0.48, 0.48)],
        5: [(-0.48, -0.48), (0.48, -0.48), (0.0, 0.0), (-0.48, 0.48), (0.48, 0.48)],
        6: [
            (-0.48, -0.52), (0.48, -0.52),
            (-0.48, 0.0), (0.48, 0.0),
            (-0.48, 0.52), (0.48, 0.52),
        ],
    }

    faces = [
        (1, (0, 0, 1), (1, 0, 0), (0, 1, 0)),   # +Z (topo no Blender)
        (6, (0, 0, -1), (1, 0, 0), (0, -1, 0)), # -Z
        (2, (0, -1, 0), (1, 0, 0), (0, 0, 1)),  # -Y
        (5, (0, 1, 0), (-1, 0, 0), (0, 0, 1)),  # +Y
        (3, (1, 0, 0), (0, 1, 0), (0, 0, 1)),   # +X
        (4, (-1, 0, 0), (0, -1, 0), (0, 0, 1)), # -X
    ]

    center = (0.0, 0.0, 1.0)
    for value, normal, u_axis, v_axis in faces:
        radius = 0.21 if value == 1 else 0.145
        for u, v in pip_coords_2d[value]:
            px = center[0] + normal[0] * 0.995 + u_axis[0] * u + v_axis[0] * v
            py = center[1] + normal[1] * 0.995 + u_axis[1] * u + v_axis[1] * v
            pz = center[2] + normal[2] * 0.995 + u_axis[2] * u + v_axis[2] * v

            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=24, ring_count=12, radius=radius, location=(px, py, pz)
            )
            pip = bpy.context.active_object
            pip.name = f"Pip_{value}_{u}_{v}"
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

    bpy.ops.export_scene.gltf(
        filepath="/output/dado_3d.glb",
        export_format="GLB",
        use_selection=False,
    )
    print("Dado 3D exportado em /output/dado_3d.glb")


if __name__ == "__main__":
    main()
