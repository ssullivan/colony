#include "Modules/ModuleManager.h"
#include "Misc/Paths.h"
#include "ShaderCore.h"

class FColonyModule : public FDefaultGameModuleImpl
{
public:
    void StartupModule() override
    {
        AddShaderSourceDirectoryMapping(TEXT("/Colony"),FPaths::Combine(FPaths::ProjectDir(),TEXT("Shaders")));
    }
};
IMPLEMENT_PRIMARY_GAME_MODULE(FColonyModule, Colony, "Colony");
