using UnrealBuildTool;
public class ColonyEditorTarget : TargetRules
{
    public ColonyEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Colony");
    }
}
