import json
from pathlib import Path

import unreal as ue


ROOT=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir())).parent
OUTPUT=ROOT/"baked"
OUTPUT.mkdir(exist_ok=True)
ASSETS=ue.EditorAssetLibrary
TOOLS=ue.AssetToolsHelpers.get_asset_tools()
EDIT=ue.MaterialEditingLibrary
RENDER=ue.RenderingLibrary
WORLD=ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
if WORLD is None:
    WORLD=ue.EditorLoadingAndSavingUtils.load_map("/Engine/Maps/Entry")
assert WORLD


def wait_for_assets():
    ue.SystemLibrary.execute_console_command(WORLD,"Editor.AsyncAssetCompilationFinishAll")


def import_source(index,filename):
    path=f"/Game/Sources/T_Specimen_{index}"
    if not ASSETS.does_asset_exist(path):
        task=ue.AssetImportTask()
        task.filename=str(ROOT/"sources"/filename)
        task.destination_path="/Game/Sources"
        task.destination_name=path.rsplit('/',1)[-1]
        task.automated=True
        task.save=True
        TOOLS.import_asset_tasks([task])
        wait_for_assets()
        if not ASSETS.does_asset_exist(path):
            imported=task.get_editor_property("imported_object_paths")
            assert imported,filename
            assert ASSETS.rename_asset(imported[0],path)
    tex=ASSETS.load_asset(path)
    assert tex,filename
    tex.set_editor_property("never_stream",True)
    tex.set_editor_property("srgb",True)
    ASSETS.save_loaded_asset(tex)
    return tex


def make_material(stone,tex,body):
    path="/Game/Strata/M_"+stone
    if ASSETS.does_asset_exist(path):
        mat=ASSETS.load_asset(path)
        EDIT.delete_all_material_expressions(mat)
    else:
        mat=TOOLS.create_asset("M_"+stone,"/Game/Strata",ue.Material,ue.MaterialFactoryNew())
    mat.set_editor_property("shading_model",ue.MaterialShadingModel.MSM_UNLIT)
    uv=EDIT.create_material_expression(mat,ue.MaterialExpressionTextureCoordinate,-860,220)
    sample=EDIT.create_material_expression(mat,ue.MaterialExpressionTextureSample,-830,-170)
    sample.set_editor_property("texture",tex)
    custom=EDIT.create_material_expression(mat,ue.MaterialExpressionCustom,-380,-40)
    pins=[]
    for name in ["SourceRGB","PlateUV"]:
        item=ue.CustomInput()
        item.set_editor_property("input_name",name)
        pins.append(item)
    custom.set_editor_property("inputs",pins)
    custom.set_editor_property("output_type",ue.CustomMaterialOutputType.CMOT_FLOAT3)
    custom.set_editor_property("description",stone+" / polished slice")
    custom.set_editor_property("code",body)
    for node,pin in [(sample,"SourceRGB"),(uv,"PlateUV")]:
        assert EDIT.connect_material_expressions(node,"",custom,pin),pin
    assert EDIT.connect_material_property(custom,"",ue.MaterialProperty.MP_EMISSIVE_COLOR)
    EDIT.recompile_material(mat)
    return mat


recipes=[
    ("Amber","Amber.png","""
float f=saturate((c.r-.42)*1.85+.25*c.g);
float rim=smoothstep(.31,.72,c.g);
float inclusion=smoothstep(.08,.32,c.b-c.g*.24);
float3 base=lerp(float3(.19,.043,.011),float3(1.,.53,.105),pow(f,1.28));
base=lerp(base,float3(1.,.87,.55),rim*.81);
base*=1.-inclusion*.71;
base+=float3(.12,.071,.022)*dust;
"""),
    ("Malachite","Malachite.png","""
float f=saturate((c.g-.11)*1.62);
float3 base=lerp(float3(.012,.092,.078),float3(.029,.59,.37),smoothstep(.015,.64,f));
base=lerp(base,float3(.74,.99,.71),smoothstep(.38,.93,f)*.82);
float fibres=pow(saturate(.5+.5*cos(f*73.+2.*dust)),8.);
base*=.87+.13*fibres;
base+=.029*dust;
"""),
    ("Aquamarine","Marble.jpg","""
float f=saturate((c.g-.43)*1.95);
float3 base=lerp(float3(.019,.115,.188),float3(.18,.75,.85),smoothstep(.08,.82,f));
base=lerp(base,float3(.94,1.,.98),smoothstep(.72,1.,f)*.71);
float glint=exp(-abs(f-.54)*98.);
base+=glint*float3(.16,.22,.23)+dust*.027;
"""),
    ("Amethyst","Onyx006_4K-JPG_Color.jpg","""
float f=saturate((c.b-.16)*1.55+(c.b-c.r)*.55);
float3 base=lerp(float3(.111,.042,.147),float3(.57,.33,.79),smoothstep(.09,.91,f));
base=lerp(base,float3(.95,.82,1.),smoothstep(.61,.99,f)*.88);
base+=float3(.31,.17,.09)*smoothstep(.08,.39,c.r-c.b);
base+=float3(.07,.05,.10)*dust;
"""),
    ("Obsidian","Onyx013_4K-JPG_Color.jpg","""
float f=saturate((c.r-.054)*1.65);
float3 base=lerp(float3(.049,.052,.089),float3(.35,.31,.41),smoothstep(.02,.61,f));
base+=float3(.30,.36,.39)*smoothstep(.54,.95,f);
base+=float3(.057,.046,.07)*pow(f,3.)+.017*dust;
""")
]
start="""
float3 c=pow(saturate(SourceRGB),.454545);
float2 cell=floor(PlateUV*1600.);
float dust=frac(52.982*frac(dot(cell,float2(.06711056,.00583715))));
"""
end="""
return pow(saturate(base),2.2);
"""
ue.log("STRATA_BAKE_START "+ue.SystemLibrary.get_engine_version())
materials=[]
for i,(stone,filename,code) in enumerate(recipes):
    ue.log("STRATA_BUILD "+stone)
    tex=import_source(i,filename)
    materials.append((stone,make_material(stone,tex,start+code+end)))
wait_for_assets()
target=RENDER.create_render_target2d(WORLD,2048,2048,ue.TextureRenderTargetFormat.RTF_RGBA8_SRGB)
results={}
for stone,mat in materials:
    ASSETS.save_loaded_asset(mat)
    RENDER.clear_render_target2d(WORLD,target,ue.LinearColor(0.,0.,0.,1.))
    RENDER.draw_material_to_render_target(WORLD,target,mat)
    file=OUTPUT/(stone+".png")
    RENDER.export_render_target(WORLD,target,str(OUTPUT),file.name)
    results[stone]=file.stat().st_size
    ue.log("STRATA_EXPORTED "+stone+" "+str(results[stone]))
RENDER.release_render_target2d(target)
(OUTPUT/"export.json").write_text(json.dumps(dict(engine=ue.SystemLibrary.get_engine_version(),outputs=results),indent=2))
ue.log("STRATA_BAKE_OK")
