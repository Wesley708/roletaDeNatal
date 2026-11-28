import math
import bpy


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.35, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def build_roleta_blender():
    clear_scene()

    walnut = make_mat("Nogueira", (0.11, 0.06, 0.04, 1.0), roughness=0.45)
    brass = make_mat("LataoPolido", (0.85, 0.66, 0.22, 1.0), roughness=0.18, metallic=0.95)
    red_enamel = make_mat("EsmalteNatalinoVermelho", (0.85, 0.12, 0.15, 1.0), roughness=0.25)
    green_enamel = make_mat("EsmalteNatalinoVerde", (0.04, 0.54, 0.26, 1.0), roughness=0.25)
    snow_mat = make_mat("NeveFresca", (0.92, 0.95, 0.98, 1.0), roughness=0.85)
    bulb_warm = make_mat(
        "LampadaQuente",
        (1.0, 0.85, 0.45, 1.0),
        roughness=0.15,
        emission=(1.0, 0.78, 0.35, 1.0),
        emission_strength=6.0,
    )

    # Aro externo em madeira chanfrada
    bpy.ops.mesh.primitive_torus_add(
        major_radius=3.15, minor_radius=0.26, major_segments=64, minor_segments=24, location=(0, 0, 3.35)
    )
    rim = bpy.context.active_object
    rim.name = "Aro_Madeira_Roleta"
    rim.rotation_euler = (math.radians(90), 0, 0)
    rim.data.materials.append(walnut)

    # Disco principal da roleta
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=64, radius=2.95, depth=0.22, location=(0, 0, 3.35)
    )
    disc = bpy.context.active_object
    disc.name = "Disco_Roleta"
    disc.rotation_euler = (math.radians(90), 0, 0)
    disc.data.materials.append(red_enamel)

    # Cubo central dourado GIRAR
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48, radius=0.68, depth=0.36, location=(0, -0.14, 3.35)
    )
    hub = bpy.context.active_object
    hub.name = "Hub_Central_Girar"
    hub.rotation_euler = (math.radians(90), 0, 0)
    hub.data.materials.append(brass)

    # 24 lâmpadas de quermesse ao redor do aro
    for i in range(24):
        ang = (i / 24.0) * math.pi * 2.0
        lx = math.cos(ang) * 3.15
        lz = 3.35 + math.sin(ang) * 3.15
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.09, location=(lx, -0.24, lz))
        bulb = bpy.context.active_object
        bulb.name = f"Lampada_{i:02d}"
        bulb.data.materials.append(bulb_warm)

    # Base em madeira + chão de neve
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.25))
    base = bpy.context.active_object
    base.name = "Base_Madeira"
    base.scale = (4.8, 0.85, 0.5)
    base.data.materials.append(walnut)

    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=18.0, fill_type="NGON", location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.name = "Solo_Neve"
    ground.data.materials.append(snow_mat)

    # Pinheiros laterais estilizados (3 camadas)
    for side in (-1, 1):
        px = side * 5.8
        for tier in range(3):
            bpy.ops.mesh.primitive_cone_add(
                vertices=24,
                radius1=1.6 - tier * 0.35,
                depth=2.0,
                location=(px, 3.2, 1.4 + tier * 1.15),
            )
            cone = bpy.context.active_object
            cone.name = f"Pinheiro_{side}_{tier}"
            cone.data.materials.append(green_enamel)

    bpy.ops.export_scene.gltf(filepath="/output/roleta_natalina.glb", export_format="GLB")
    print("Roleta Natalina exportada em /output/roleta_natalina.glb")


if __name__ == "__main__":
    build_roleta_blender()
