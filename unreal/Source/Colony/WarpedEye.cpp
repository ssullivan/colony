#include "WarpedEye.h"
#include "GlobalShader.h"
#include "ShaderParameterStruct.h"
#include "RenderGraphUtils.h"
#include "RHIGPUReadback.h"
#include "RHIStaticStates.h"
#include "Engine/TextureRenderTarget2D.h"

class FRetinalCS : public FGlobalShader
{
    DECLARE_GLOBAL_SHADER(FRetinalCS);
    SHADER_USE_PARAMETER_STRUCT(FRetinalCS,FGlobalShader);
    BEGIN_SHADER_PARAMETER_STRUCT(FParameters,)
        SHADER_PARAMETER_RDG_TEXTURE(Texture2D, LeftSource)
        SHADER_PARAMETER_RDG_TEXTURE(Texture2D, RightSource)
        SHADER_PARAMETER_SAMPLER(SamplerState, EyeSampler)
        SHADER_PARAMETER(float, Scale)
        SHADER_PARAMETER(float, Power)
        SHADER_PARAMETER(float, SourceSize)
        SHADER_PARAMETER(float, Gain)
        SHADER_PARAMETER(float, Noise)
        SHADER_PARAMETER(uint32, Seed)
        SHADER_PARAMETER(uint32, IsSRGB)
        SHADER_PARAMETER_RDG_BUFFER_UAV(RWBuffer<uint>, Packed)
    END_SHADER_PARAMETER_STRUCT()
};
IMPLEMENT_GLOBAL_SHADER(FRetinalCS,"/Colony/Retina.usf","MainCS",SF_Compute);

void FWarpedEye::Begin()
{
    if(Profile)
    {
        ENQUEUE_RENDER_COMMAND(StartEyes)([this](FRHICommandListImmediate& Cmd){
            for(auto& Stamp:Time) if(!Stamp.IsValid()) Stamp=RHICreateRenderQuery(RQT_AbsoluteTime);
            Cmd.EndRenderQuery(Time[0]);
        });
    }
}

void FWarpedEye::Project(UTextureRenderTarget2D* Left,UTextureRenderTarget2D* Right,
    TArray<uint8>& Pixels,float Gain,float Noise,uint32 Seed)
{
    auto* L=Left->GameThread_GetRenderTargetResource();
    auto* R=Right->GameThread_GetRenderTargetResource();
    ENQUEUE_RENDER_COMMAND(RetinalTransform)([this,L,R,Gain,Noise,Seed,&Pixels](FRHICommandListImmediate& Cmd){
        if(Profile) Cmd.EndRenderQuery(Time[1]);
        if(!Readback) Readback=MakeUnique<FRHIGPUBufferReadback>(TEXT("StereoG8"));
        FRDGBuilder Graph(Cmd);
        auto* P=Graph.AllocParameters<FRetinalCS::FParameters>();
        P->LeftSource=Graph.RegisterExternalTexture(CreateRenderTarget(L->GetRenderTargetTexture(),TEXT("EyeLeft")));
        P->RightSource=Graph.RegisterExternalTexture(CreateRenderTarget(R->GetRenderTargetTexture(),TEXT("EyeRight")));
        P->EyeSampler=TStaticSamplerState<SF_Bilinear,AM_Clamp,AM_Clamp>::GetRHI();
        P->Scale=Scale;
        P->Power=Power;
        P->SourceSize=Size;
        P->Gain=Gain;
        P->Noise=Noise;
        P->Seed=Seed;
        P->IsSRGB=EnumHasAnyFlags(P->LeftSource->Desc.Flags,TexCreate_SRGB) ? 1 : 0;
        const uint32 SRGB=P->IsSRGB;
        FRDGBufferRef Out=Graph.CreateBuffer(FRDGBufferDesc::CreateBufferDesc(4,32768),TEXT("RetinaBytes"));
        P->Packed=Graph.CreateUAV(Out,PF_R32_UINT);
        TShaderMapRef<FRetinalCS> Shader(GetGlobalShaderMap(GMaxRHIFeatureLevel));
        FComputeShaderUtils::AddPass(Graph,RDG_EVENT_NAME("ColonyStereoRetina"),Shader,P,FIntVector(8,32,2));
        TRefCountPtr<FRDGPooledBuffer> Buffer;
        Graph.QueueBufferExtraction(Out,&Buffer,ERHIAccess::CopySrc);
        Graph.Execute();
        if(Profile) Cmd.EndRenderQuery(Time[2]);
        Readback->EnqueueCopy(Cmd,Buffer->GetRHI(),131072);
        if(Profile) Cmd.EndRenderQuery(Time[3]);
        // COL1 is a lockstep contract. Wait once for both eyes.
        Cmd.ImmediateFlush(EImmediateFlushType::FlushRHIThread);
        Readback->Wait(Cmd,Cmd.GetGPUMask());
        void* Bytes=Readback->Lock(131072);
        check(Bytes && Pixels.Num()==131072);
        FMemory::Memcpy(Pixels.GetData(),Bytes,131072);
        Readback->Unlock();
        if(Profile)
        {
            uint64 T[4]={};
            for(int i=0;i<4;++i) RHIGetRenderQueryResult(Time[i],T[i],true);
            UE_LOG(LogTemp,Display,TEXT("RETINA_GPU %llu %llu %llu %d"),T[1]-T[0],T[2]-T[1],T[3]-T[2],SRGB);
        }
    });
    FRenderCommandFence Fence;
    Fence.BeginFence();
    Fence.Wait();
}
