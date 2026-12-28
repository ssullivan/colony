"""Run with UnrealEditor-Cmd -run=pythonscript -script=..."""
import unreal as ue
from pathlib import Path

tools = ue.AssetToolsHelpers.get_asset_tools()
edit = ue.MaterialEditingLibrary
library = ue.EditorAssetLibrary
root = "/Game/Art"
for name in ["Fish", "Rock", "Sand"]:
    job = ue.AssetImportTask()
    job.filename = str(Path(ue.Paths.project_dir()).resolve() / "Local" / ("T_"+name+".png"))
    job.destination_path = root
    job.automated = True
    job.replace_existing = True
    job.save = True
    tools.import_asset_tasks([job])
    texture = library.load_asset(root + "/T_" + name)
    assert texture
    texture.set_editor_property("never_stream",True)
    library.save_loaded_asset(texture,False)
    path = root + "/M_" + name
    mat = library.load_asset(path) if library.does_asset_exist(path) else tools.create_asset(
        "M_"+name, root, ue.Material, ue.MaterialFactoryNew())
    edit.delete_all_material_expressions(mat)

    def node(kind, x, y, **kwargs):
        obj = edit.create_material_expression(mat, getattr(ue,"MaterialExpression"+kind), x, y)
        for k,v in kwargs.items():
            obj.set_editor_property(k,v)
        return obj

    def link(src,dest,pin=""):
        assert edit.connect_material_expressions(src, "", dest, pin), pin

    tex = node("TextureSample",-330,0,texture=texture)
    if name != "Fish":
        mat.set_editor_property("used_with_instanced_static_meshes", True)
        world = node("WorldPosition",-1600,0)
        xy = node("ComponentMask",-1350,0,r=True,g=True,b=False,a=False)
        z = node("ComponentMask",-1350,250,r=False,g=False,b=True,a=False)
        link(world,xy)
        link(world,z)
        skew = node("Multiply",-1110,220,const_b=.72)
        link(z,skew,"A")
        coord = node("Add",-900,0)
        link(xy,coord,"A")
        link(skew,coord,"B")
        scale = node("Multiply",-660,0,const_b=1./(235 if name=="Sand" else 175))
        link(coord,scale,"A")
        link(scale,tex,"UVs")
    assert edit.connect_material_property(tex,"RGB",ue.MaterialProperty.MP_BASE_COLOR)
    gloss = node("Constant",-330,360,r=.31 if name=="Fish" else .88)
    edit.connect_material_property(gloss,"",ue.MaterialProperty.MP_ROUGHNESS)
    if name=="Fish":
        mat.set_editor_property("two_sided",True)
        glow = node("Multiply",-100,260,const_b=.25)
        link(tex,glow,"A")
        edit.connect_material_property(glow,"",ue.MaterialProperty.MP_EMISSIVE_COLOR)
    edit.recompile_material(mat)
    library.save_loaded_asset(mat,False)
    ue.log("COLONY ART " + path)
