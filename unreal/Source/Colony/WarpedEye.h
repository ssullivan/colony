#pragma once
#include "CoreMinimal.h"
#include "RHIGPUReadback.h"

struct FWarpedEye
{
    int32 Size=1024;
    float Scale=.25f, Power=3.f;
    bool Profile=false;
    TUniquePtr<FRHIGPUBufferReadback> Readback;
    FRenderQueryRHIRef Time[4];
    void Begin();
    void Project(class UTextureRenderTarget2D*,class UTextureRenderTarget2D*,TArray<uint8>&,float,float,uint32);
};
