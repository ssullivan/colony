using UnrealBuildTool;
public class Colony : ModuleRules
{
    public Colony(ReadOnlyTargetRules target) : base(target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core","CoreUObject","Engine","InputCore","RenderCore","RHI","PhysicsCore","ProceduralMeshComponent","Slate","SlateCore" });
    }
}
