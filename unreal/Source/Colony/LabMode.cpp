#include "LabMode.h"
#include "SpinTarget.h"
#include "DirectionalReef.h"
#include "Swimmer.h"
#include "WarpedEye.h"
#include "Misc/FileHelper.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Engine/GameViewportClient.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/Texture2D.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Windows/WindowsHWrapper.h"

void RecognitionSpecimen(AActor*,int32,int32,float);
void BuildReef(UWorld*, int32);
void BuildVisionChallenge(UWorld*,int32);
void BuildEyeChart(UWorld*);
AActor* CreatePairBranch(UWorld*);
void SetBeacon(AStaticMeshActor*,int32);

// Seeded cubic B-spline. The worker never exports future control points.
static FVector WanderingGoal(int32 Key,double Age)
{
    const double T=FMath::Max(0.,Age)/1.35;
    const int32 Segment=FMath::FloorToInt(T);
    const double U=T-Segment,V=1.-U;
    auto Knot=[Key](int32 I)
    {
        FRandomStream Stream(int32(uint32(Key) ^ (0x9e3779b9u*uint32(I+17))));
        const double X=Stream.FRandRange(648,755);
        const double Y=Stream.FRandRange(-155,155);
        const double Z=Stream.FRandRange(345,555);
        return FVector(X,Y,Z);
    };
    return (Knot(Segment)*(V*V*V)+Knot(Segment+1)*(4.-6.*U*U+3.*U*U*U)
        +Knot(Segment+2)*(4.-6.*V*V+3.*V*V*V)+Knot(Segment+3)*(U*U*U))/6.;
}

// Fixed shape challenges share a start point and direction across checkpoints.
// Speed ramps integrate to the same distance as the constant-speed loop.
// A study runs in its own standalone worker process. These settings are
// written by the test harness and are never included in the sensor packet.
static FString StudyPath;
static const FString& ReefPath()
{
    if (!StudyPath.IsEmpty()) return StudyPath;
    static const FString Mode=[](){
        FString Value;
        FParse::Value(FCommandLine::Get(),TEXT("ReefPath="),Value);
        return Value;
    }();
    return Mode;
}

static int32 SpinVariant=INDEX_NONE;
static uint32 SpinSchedule=0;
static void UpdateSpin(AStaticMeshActor* Actor,int32 Key,double Age)
{
    if(SpinVariant!=INDEX_NONE)
        Actor->SetActorRotation(SpinTarget::Rotation(Key,SpinVariant,Age,SpinSchedule),ETeleportType::TeleportPhysics);
}

static bool StationaryGoal()
{
    return ReefPath()==TEXT("fixed") || ReefPath()==TEXT("pulse") || ReefPath()==TEXT("medium") || ReefPath()==TEXT("mediumslow");
}

static double GoalScale(double Age,int32 Key)
{
    // Cycle lengths are multiples of four control steps. Evaluate first touch offline.
    double Period=ReefPath()==TEXT("mediumslow") ? 3.2 : 2.4;
    if(FParse::Param(FCommandLine::Get(),TEXT("PulseTraining")))
    {
        Period=1.8+.2*((Key>>8)%9);
        Age+=.05*((Key>>12)%36);
    }
    double Offset=0.;
    FParse::Value(FCommandLine::Get(),TEXT("PulseOffset="),Offset);
    Age+=Offset;
    return .625+(ReefPath()==TEXT("fixed") ? 0. : .225*FMath::Sin(2.*PI*Age/Period));
}

static FVector MultiGoal(int32 Key,double Age)
{
    const FString& Mode=ReefPath();
    if(SpinVariant!=INDEX_NONE) return SpinTarget::Center(Key,SpinVariant,Age);
    if(StationaryGoal()) return FVector(700.,(Key&8) ? -80. : 80.,(Key&16) ? 395. : 505.);
    if(Mode==TEXT("curriculum") || Mode==TEXT("crossings"))
    {
        if((Key>>6)%5==0) return WanderingGoal(Key,Age);
        const double T=FMath::Max(0.,Age), D=10.75;
        const double Sign=(Key&8) ? -1. : 1.;
        const int32 Kind=(Key>>6)%5;
        const double Ramp=Kind==2 ? .75 : Kind==3 ? -.75 : 0.;
        const double Phase=T+Ramp*T*(T/D-1.);
        // Extra speed is a test condition only. Scale integrated distance
        // while keeping start phase and the duration of the ramp unchanged.
        const double Rate=(Mode==TEXT("crossings") && (Key&1024)) ? 1.6 : 1.;
        const double Angle=2.*PI*(Rate*Phase/(6.2+.35*((Key>>12)%8))+.025*((Key>>16)%40));
        if(Kind==4)
            return FVector(700.,Sign*105.*(1.-4.*FMath::Abs(FMath::Fractional(T/6.)-.5)),450.);
        return FVector(700.,Sign*95.*FMath::Sin(Angle),450.+95.*FMath::Cos(Angle));
    }
    if(Mode.IsEmpty() || Mode==TEXT("wander")) return WanderingGoal(Key,Age);
    const double T=FMath::Max(0.,Age);
    const double Sign=(Key&8) ? -1. : 1.;
    constexpr double Radius=95., Period=7.5, Duration=10.75;
    if(Mode==TEXT("zigzag"))
    {
        auto Triangle=[](double Cycles){
            return 1.-4.*FMath::Abs(FMath::Fractional(Cycles)-.5);
        };
        return FVector(700.,Sign*120.*Triangle(T/5.+.25),450.+Radius*Triangle(T/10.+.5));
    }
    if(Mode==TEXT("rectangle"))
    {
        // Start halfway along the top edge and traverse at constant speed.
        const double D=FMath::Frac(T/Period)*860.;
        const double Y=D<120.? D : D<310.? 120. : D<550.? 430.-D : D<740.? -120. : D-860.;
        const double Z=D<120.? Radius : D<310.? 215.-D : D<550.? -Radius : D<740.? D-645. : Radius;
        return FVector(700.,Sign*Y,450.+Z);
    }
    checkf(Mode==TEXT("loop") || Mode==TEXT("accelerate") || Mode==TEXT("decelerate"),
        TEXT("Unsupported ReefPath %s"),*Mode);
    const double Ramp=(Mode==TEXT("accelerate")) ? 1. : (Mode==TEXT("decelerate")) ? -1. : 0.;
    const double S=FMath::Min(T,Duration);
    const double Phase=T+.75*Ramp*(S*(S/Duration-1.)+(T-S));
    const double StartPhase=FParse::Param(FCommandLine::Get(),TEXT("OpenWater")) ? ((Key>>8)%1000)*.001 : 0.;
    const double Angle=2.*PI*(Phase/Period+StartPhase);
    return FVector(700.,Sign*Radius*FMath::Sin(Angle),450.+Radius*FMath::Cos(Angle));
}

ALabMode::ALabMode()
{
    DefaultPawnClass=nullptr;
    HUDClass=ALabHUD::StaticClass();
    PrimaryActorTick.bCanEverTick=true;
    PrimaryActorTick.bStartWithTickEnabled=true;
    PrimaryActorTick.bTickEvenWhenPaused=true;
    PrimaryActorTick.TickGroup=TG_PostPhysics;
}

void ALabMode::Generate()
{
    BuildReef(GetWorld(),Seed);
    if(FParse::Param(FCommandLine::Get(),TEXT("RetinaChallenges")))
        BuildVisionChallenge(GetWorld(),Seed);
}

void ALabMode::BeginPlay()
{
    Super::BeginPlay();
    const TCHAR* Args=FCommandLine::Get();
    FParse::Value(Args,TEXT("Seed="),Seed);
    FParse::Value(Args,TEXT("LabSeconds="),Duration);
    FParse::Value(Args,TEXT("Exposure="),Exposure);
    FParse::Value(Args,TEXT("NoiseG8="),Noise);
    if(FParse::Param(Args,TEXT("FishView"))) Mode=4;
    KeyTest=FParse::Param(Args,TEXT("KeyTest"));
    Lockstep=FParse::Param(Args,TEXT("Lockstep"));
    Batch=FParse::Param(Args,TEXT("BatchFish"));
    Generate();
    if(FParse::Param(Args,TEXT("RetinaChart"))) BuildEyeChart(GetWorld());
    Watching=Lockstep && FParse::Param(Args,TEXT("WatchTraining"));
    Sphere=GetWorld()->SpawnActor<AStaticMeshActor>(Target,FRotator::ZeroRotator);
    Sphere->Tags.Add(TEXT("ColonyGoal"));
    auto* Mesh=Sphere->GetStaticMeshComponent();
    Mesh->SetMobility(EComponentMobility::Movable);
    Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Sphere.Sphere")));
    Mesh->SetWorldScale3D(FVector(.85));
    auto* Paint=Mesh->CreateDynamicMaterialInstance(0,LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")));
    if(Paint) Paint->SetVectorParameterValue(TEXT("Color"),FLinearColor(3,1.7f,.08f));
    Fish=GetWorld()->SpawnActor<ASwimmer>(FVector(0,0,450),FRotator::ZeroRotator);
    View=GetWorld()->SpawnActor<ACameraActor>();
    auto* PC=GetWorld()->GetFirstPlayerController();
    PC->Possess(Fish);
    PC->bAutoManageActiveCameraTarget=false;
    View->GetCameraComponent()->bConstrainAspectRatio=false; PC->SetViewTarget(View);
    float Fov=85, Separation=6, Toe=0;
    FParse::Value(Args,TEXT("EyeFov="),Fov);
    FParse::Value(Args,TEXT("BaselineCm="),Separation);
    FParse::Value(Args,TEXT("EyeYaw="),Toe);
    FString Vision=TEXT("uniform");
    FParse::Value(Args,TEXT("RetinaMode="),Vision);
    FParse::Value(Args,TEXT("RetinaSnapshot="),SnapshotDir);
    ProfileRetina=FParse::Param(Args,TEXT("RetinaProfile"));
    if(Vision==TEXT("warped"))
    {
        Warp=MakeShared<FWarpedEye>();
        Warp->Profile=ProfileRetina;
        FParse::Value(Args,TEXT("RetinaSourceSize="),Warp->Size);
        FParse::Value(Args,TEXT("RetinaCenterScale="),Warp->Scale);
        FParse::Value(Args,TEXT("RetinaExponent="),Warp->Power);
        if(!FMath::IsPowerOfTwo(Warp->Size) || Warp->Size<256 || Warp->Size>2048 ||
           !(Warp->Scale>0 && Warp->Scale<=1 && Warp->Power>=1 && Warp->Power<=8) ||
           FParse::Param(Args,TEXT("SurfaceStudy")))
            UE_LOG(LogTemp,Fatal,TEXT("Invalid retinal projection or incompatible SurfaceStudy"));
    }
    else if(Vision!=TEXT("uniform") && Vision!=TEXT("foveated"))
        UE_LOG(LogTemp,Fatal,TEXT("Unknown RetinaMode"));
    const int Source=Warp ? Warp->Size : 256;
    UE_LOG(LogTemp,Display,TEXT("RETINA_CONFIG %s %d %.8f %.8f %.5f %.5f %.5f"),
        *Vision,Source,Warp?Warp->Scale:1.f,Warp?Warp->Power:1.f,Fov,Separation,Toe);
    SensorRng.Initialize(Seed);
    if(Batch) GetWorld()->GetGameViewport()->bDisableWorldRendering=true;
    Pixels.SetNumZeroed(131072);
    EyeToe=Toe;
    for(int Side : {-1,1})
    {
        auto* Eye=NewObject<USceneCaptureComponent2D>(Fish);
        Eye->SetupAttachment(Fish->GetRootComponent());
        Eye->SetRelativeLocationAndRotation(FVector(12,Side*Separation*.5,2),FRotator(0,Side*Toe,0));
        Eye->bOverride_CustomNearClippingPlane=true;
        Eye->CustomNearClippingPlane=GNearClippingPlane;
        Eye->FOVAngle=FMath::Clamp(Fov,25.f,160.f);
        Eye->bCaptureEveryFrame=false;
        Eye->bCaptureOnMovement=false;
        Eye->CaptureSource=SCS_FinalColorLDR;
        Eye->HideActorComponents(Fish);
        Eye->TextureTarget=NewObject<UTextureRenderTarget2D>(Eye);
        Eye->TextureTarget->InitCustomFormat(Source,Source,PF_B8G8R8A8,false);
        Eye->RegisterComponent();
        Eyes.Add(Eye);
        auto* Feed=UTexture2D::CreateTransient(256,256,PF_B8G8R8A8);
        Feed->Filter=TF_Nearest;
        Feed->SRGB=true;
        Feed->UpdateResource();
        Feeds.Add(Feed);
    }
    if(Watching) FParse::Value(Args,TEXT("SchoolSlot="),School);
    if(School==9 && Batch && FParse::Param(Args,TEXT("StereoBench")))
    {
        // Scoring camera only. No depth data in the sensor packet.
        DepthBench=NewObject<USceneCaptureComponent2D>(Fish);
        DepthBench->SetupAttachment(Eyes[0]);
        DepthBench->FOVAngle=Eyes[0]->FOVAngle;
        DepthBench->bOverride_CustomNearClippingPlane=true;
        DepthBench->CustomNearClippingPlane=GNearClippingPlane;
        DepthBench->bCaptureEveryFrame=false;
        DepthBench->bCaptureOnMovement=false;
        DepthBench->CaptureSource=SCS_SceneDepth;
        DepthBench->HideActorComponents(Fish);
        DepthBench->TextureTarget=NewObject<UTextureRenderTarget2D>(DepthBench);
        DepthBench->TextureTarget->InitCustomFormat(256,256,PF_FloatRGBA,true);
        DepthBench->RegisterComponent();
    }
    if(Watching && !Batch && School<0) OpenBrain();
    // A separate offscreen study must never reset the live watch channel.
    Study=Batch && Watching && FParse::Param(Args,TEXT("StudyWorker"));
    const FString Channel=School>=0 ? FString::Printf(TEXT("Local\\ColonySchoolV2_%d"),School) :
        (Study ? TEXT("Local\\ColonyStudy1") : TEXT("Local\\Colony1"));
    Mapping=CreateFileMappingW(INVALID_HANDLE_VALUE,nullptr,PAGE_READWRITE,0,131328,
        *Channel);
    if(School>=0 && Mapping && GetLastError()==ERROR_ALREADY_EXISTS)
    {
        uint8* Existing=(uint8*)MapViewOfFile(Mapping,FILE_MAP_READ,0,0,131328);
        const bool Active=Existing && !FMemory::Memcmp(Existing,"COL1",4);
        if(Existing) UnmapViewOfFile(Existing);
        if(Active) { UE_LOG(LogTemp,Error,TEXT("School slot already in use")); FPlatformMisc::RequestExit(false); return; }
    }
    if(Mapping) Bus=(uint8*)MapViewOfFile(Mapping,FILE_MAP_ALL_ACCESS,0,0,131328);
    // Optional sibling mapping, leaving every COL1 byte and tag unchanged.
    if(Bus)
    {
        RetinaMapping=CreateFileMappingW(INVALID_HANDLE_VALUE,nullptr,PAGE_READWRITE,0,28,
            *(Channel+TEXT("_Retina")));
        void* Config=RetinaMapping ? MapViewOfFile(RetinaMapping,FILE_MAP_WRITE,0,0,28) : nullptr;
        if(!Config) UE_LOG(LogTemp,Fatal,TEXT("Cannot publish retinal calibration"));
        const float Params[]={float(Source),Warp?Warp->Scale:1.f,Warp?Warp->Power:1.f,
                              Eyes[0]->FOVAngle,Separation,Toe};
        FMemory::Memcpy(Config,Warp?"WRP1":"REC1",4);
        FMemory::Memcpy(static_cast<uint8*>(Config)+4,Params,sizeof(Params));
        UnmapViewOfFile(Config);
    }
    if(Bus) { FMemory::Memzero(Bus,131328); if(School>=0) FMemory::Memcpy(Bus+80,"SCH2",4); if(Study) FMemory::Memcpy(Bus+80,"STU1",4); if(Watching) FMemory::Memcpy(Bus+76,"TRN1",4); FMemory::Memcpy(Bus,"COL1",4); }
    if(Lockstep)
    {
        // Physics already substeps at 120 Hz. In this comparison update
        // the kinematic target every substep, retaining 50 ms exposures.
        const int32 Rate=FParse::Param(FCommandLine::Get(),TEXT("FineSpin")) ? 120 : 60;
        FApp::SetFixedDeltaTime(1./Rate);
        FApp::SetUseFixedTimeStep(true);
        UE_LOG(LogTemp,Display,TEXT("COLONY_LOCKSTEP_HZ %d"),Rate);
    }
    Start=FPlatformTime::Seconds();
    UE_LOG(LogTemp,Display,TEXT("Colony ready seed=%d shared=%d"),Seed,Bus!=nullptr);
}

void ALabMode::EndPlay(const EEndPlayReason::Type Reason)
{
    if(Bus) { FMemory::Memzero(Bus,4); UnmapViewOfFile(Bus); }
    CloseBrain();
    if(RetinaMapping) CloseHandle(RetinaMapping);
    if(Mapping) CloseHandle(Mapping);
    Super::EndPlay(Reason);
}

void ALabMode::Publish()
{
    if(!Bus) return;
    auto* Seq=reinterpret_cast<volatile uint32*>(Bus+4);
    *Seq=Frame*2-1;
    FPlatformMisc::MemoryBarrier();
    FMemory::Memcpy(Bus+8,&Clock,8);
    FMemory::Memcpy(Bus+16,Sensors,sizeof Sensors);
    float Range=FVector::Distance(Target,Fish->GetActorLocation())*.01;
    if(School>=0)
    {
        FMemory::Memcpy(Bus+84,"EYE1",4);
        FMemory::Memcpy(Bus+88,EyePose,sizeof(EyePose));
        const float Optics[]={Eyes[0]->FOVAngle,
            float((Eyes[1]->GetRelativeLocation().Y-Eyes[0]->GetRelativeLocation().Y)*.01),EyeToe};
        FMemory::Memcpy(Bus+244,Optics,sizeof(Optics));
    }
    FMemory::Memcpy(Bus+128,&Range,4);
    FMemory::Memcpy(Bus+132,&Fish->Collisions,4);
    FMemory::Memcpy(Bus+136,&Ack,4);
    FMemory::Memcpy(Bus+140,&Episode,4);
    if(Study) Bus[84]=SkipImage ? 0 : 1;
    if(SkipImage) FMemory::Memzero(Bus+256,Pixels.Num());
    else FMemory::Memcpy(Bus+256,Pixels.GetData(),Pixels.Num());
    FPlatformMisc::MemoryBarrier();
    *Seq=Frame*2;
}

void ALabMode::ReadAction()
{
    if(!Bus) return;
    auto* Seq=reinterpret_cast<volatile uint32*>(Bus+96);
    uint32 Next=*Seq;
    if(!Next || Next==Ack || (Next&1)) return;
    FPlatformMisc::MemoryBarrier();
    struct {float Drive[4]; uint32 ResetFlag; int32 NewSeed;} Packet;
    FMemory::Memcpy(&Packet,Bus+100,24);
    const bool SkipRequested=Study && !Packet.ResetFlag && !FMemory::Memcmp(Bus+124,"SKIP",4);
    float Aim[2]{};
    // Offset 124 is SKIP only for study workers. Legacy AIM1 has zero sway.
    float Sway = 0.f;
    const bool Fins = School>=0 && !Study && !FMemory::Memcmp(Bus+232,"FIN1",4);
    if(Fins) FMemory::Memcpy(&Sway,Bus+124,4);
    if(Fins || (School>=0 && !FMemory::Memcmp(Bus+232,"AIM1",4)))
        FMemory::Memcpy(Aim,Bus+236,sizeof(Aim));
    FTrainingStats Snapshot;
    static_assert(sizeof(Snapshot)==88);
    if(Watching) FMemory::Memcpy(&Snapshot,Bus+144,sizeof(Snapshot));
    FPlatformMisc::MemoryBarrier();
    if(*Seq!=Next) return;
    if(Watching)
    {
        Stats=Snapshot;
        if(School<0) ReceiveBrain(Packet.ResetFlag!=0);
    }
    if(School>=0)
    {
        // Conjugate yaw and pitch in degrees. One motor command per 50 ms.
        for(int i=0;i<2;++i)
        {
            const float Limit=i==0 ? 32.f : 22.f;
            const float Demand=FMath::IsFinite(Aim[i]) ? FMath::Clamp(Aim[i],-Limit,Limit) : 0.f;
            EyePose[i]=Packet.ResetFlag ? 0.f : FMath::Clamp(Demand,EyePose[i]-5.f,EyePose[i]+5.f);
        }
        for(int i=0;i<Eyes.Num();++i)
            Eyes[i]->SetRelativeRotation(FRotator(EyePose[1],EyePose[0]+(i ? EyeToe : -EyeToe),0));
    }
    // Offline motor replay only. No exposure is used for a decision here.
    SkipImage=SkipRequested || (School==6 && Batch && FParse::Param(FCommandLine::Get(),TEXT("ContactReplay")));
    if(Watching && Batch && School>=7 && FParse::Param(FCommandLine::Get(),TEXT("PropulsionStudy")))
    {
        static const TCHAR* Paths[]={TEXT("crossings"),TEXT("zigzag"),TEXT("rectangle"),TEXT("pulse"),TEXT("medium"),
            TEXT("spin0"),TEXT("spin1"),TEXT("spin2"),TEXT("spin3"),TEXT("spinTilt"),
            TEXT("spinH"),TEXT("spinV"),TEXT("spinRingH"),TEXT("spinRingV"),
            TEXT("varSpinH"),TEXT("varSpinV"),TEXT("varSpinRingH"),TEXT("varSpinRingV"),TEXT("varSpinD")};
        const uint32 PathIndex=Stats.History[9]&255;
        const uint32 Drive=Stats.History[10], Flow=Stats.History[11];
        if(PathIndex<UE_ARRAY_COUNT(Paths) && Drive)
        {
            if(Packet.ResetFlag)
            {
                StudyPath=Paths[PathIndex];
                SpinSchedule=Stats.History[9]>>8;
                SpinVariant=PathIndex>=5 ? int32(PathIndex)-5 : INDEX_NONE;
                Sphere->Tags.Remove(TEXT("RotatingMark"));
                Sphere->Tags.Remove(TEXT("PaintedRing"));
                if(SpinTarget::IsRing(SpinVariant)) Sphere->Tags.Add(TEXT("PaintedRing"));
                Sphere->SetActorRotation(FQuat::Identity,ETeleportType::TeleportPhysics);
                if(SpinVariant!=INDEX_NONE) Sphere->Tags.Add(TEXT("RotatingMark"));
                Sphere->SetActorScale3D(FVector(.85));
            }
            const double Resistance=FMath::Clamp(int32(Drive&65535),50,250)*.01;
            const double Power=FMath::Clamp(int32(Drive>>16),70,130)*.01;
            const FVector Bias(int32(Flow&255)-128,int32((Flow>>8)&255)-128,int32((Flow>>16)&255)-128);
            if(Packet.ResetFlag || Power!=Fish->DriveScale || Resistance!=Fish->DragScale || Bias!=Fish->FlowBias)
                UE_LOG(LogTemp,Display,TEXT("PROPULSION_STUDY %u %u %u %u"),Next,Stats.History[9],Drive,Flow);
            Fish->DriveScale=Power;
            Fish->DragScale=Resistance;
            Fish->FlowBias=Bias;
        }
    }
    if(Packet.ResetFlag) ResetEpisode(Packet.NewSeed);
    // Test harness only. The final outbound panel word selects a resistance
    // percentage. No label or drag parameter is returned in the observation.
    if(Watching && Batch && School==8 && FParse::Param(FCommandLine::Get(),TEXT("DragStudy"))
            && Stats.History[11]>=50 && Stats.History[11]<=250)
    {
        const double Scale=Stats.History[11]*.01;
        if(Packet.ResetFlag || Scale!=Fish->DragScale)
            UE_LOG(LogTemp,Display,TEXT("DRAG_STUDY %u %.6f"),Next,Scale);
        Fish->DragScale=Scale;
    }
    for(int i=0;i<4;i++)
        Fish->Commands[i]=FMath::IsFinite(Packet.Drive[i])?FMath::Clamp(Packet.Drive[i],-1.f,1.f):0;
    Fish->PectoralDemand=(!Packet.ResetFlag && FMath::IsFinite(Sway)) ? FMath::Clamp(Sway,-1.f,1.f) : 0.f;
    if(Fins) FMemory::Memcpy(Bus+124,"FIN2",4);
    Ack=Next;
    LastAction=FPlatformTime::Seconds();
    Fish->External=true;
    Waiting=false;
}

void ALabMode::ResetEpisode(int32 NewSeed)
{
    if(NewSeed!=Seed)
    {
        TArray<AActor*> Old;
        UGameplayStatics::GetAllActorsWithTag(this,TEXT("ColonyReef"),Old);
        for(auto* A:Old) A->Destroy();
        Seed=NewSeed;
        Generate();
    }
    SensorRng.Initialize(Seed);
    if(Watching)
    {
        FRandomStream Placement(Seed ^ 0x51C8A);
        const int32 Level=School>=0 ? FMath::Min(Stats.History[3],4u) : 0;
        const int32 Motion=School>=0 ? FMath::Min(Stats.History[7],3u) : 0;
        const float Side=95.f+20.f*Level, Height=45.f+10.f*Level;
        FCollisionQueryParams Query;
        Query.AddIgnoredActor(Fish.Get());
        Query.AddIgnoredActor(Sphere.Get());
        bool Clear=false;
        for(int32 Try=0; Try<32; ++Try)
        {
            Target.Y=Placement.FRandRange(-Side,Side);
            Target.Z=450+Placement.FRandRange(-Height,Height);
            Target.X=700+(Level ? Placement.FRandRange(-20.f*Level,20.f*Level) : 0.f);
            Clear=School<0 || !GetWorld()->OverlapBlockingTestByChannel(Target,FQuat::Identity,
                ECC_Pawn,FCollisionShape::MakeSphere(46.f+15.f*Motion),Query);
            if(Clear) break;
        }
        if(!Clear) Target=FVector(700,0,450);
        // Present each pattern against the same background in the optical bench test.
        if(School==9 && Stats.History[8] && FParse::Param(FCommandLine::Get(),TEXT("TargetCheck")))
            Target=FVector(175,0,450);
        if(School>=0)
        {
            // The study selects a mesh independently of the center path.
            // Nothing about this choice enters the fish's sensor packet.
            const bool Spiky=SpinVariant!=INDEX_NONE && !SpinTarget::IsRing(SpinVariant) &&
                Stats.History[8]==SpinTarget::SpikyCode;
            const bool Solid=SpinVariant!=INDEX_NONE && !SpinTarget::IsRing(SpinVariant) &&
                SpinTarget::IsSolid(int32(Stats.History[8]));
            const int32 Code=Solid ? int32(Stats.History[8]) : SpinTarget::IsRing(SpinVariant) ? SpinTarget::RingCode :
                Spiky ? SpinTarget::SpikyCode : SpinVariant!=INDEX_NONE ? SpinTarget::Code :
                int32(FMath::Min(193u,Stats.History[8]));
            Sphere->Tags.Remove(TEXT("SpikySphere"));
            Sphere->Tags.Remove(TEXT("PaintedSolid"));
            if(Solid) Sphere->Tags.Add(TEXT("PaintedSolid"));
            if(Spiky) Sphere->Tags.Add(TEXT("SpikySphere"));
            SetBeacon(Sphere.Get(),Code);
            if(SpinVariant!=INDEX_NONE)
                UE_LOG(LogTemp,Display,TEXT("PATCH_MESH %d %d"),Seed,Code);
        }
        // Isolated optical trials. Controls never enter the camera or sensor packet.
        EntrySpeed=0;
        if(School==9 && FParse::Param(FCommandLine::Get(),TEXT("TargetCheck")))
        {
            const uint32 Entry=Stats.History[9];
            Sphere->SetActorHiddenInGame(Entry==3);
            if(DepthBench && Entry>=4 && Entry<=6)
            {
                // Paired stationary and opposite transverse motion trials.
                Target=FVector(Placement.FRandRange(620,720), Entry==5 ? -95 : 95,495);
                EntrySpeed=Entry==4 ? 0 : FMath::Clamp(Stats.History[10],40u,150u);
            }
            if(Entry==1 || Entry==2)
            {
                const int32 HeightCm=FMath::Clamp(int32(Stats.History[11]),0,120);
                Target=FVector(175,Entry==1 ? -220 : 220,450+(HeightCm ? HeightCm-60 : 0));
                if(FParse::Param(FCommandLine::Get(),TEXT("CoralCrossing")))
                    Target=FVector(285,Entry==1 ? -310 : 310,Target.Z);
                EntrySpeed=FMath::Clamp(Stats.History[10],40u,200u);
            }
        }
        if(School>=0 && FParse::Param(FCommandLine::Get(),TEXT("SwimCrossing")))
        {
            // Cross early in the approach, then continue at a slower pace.
            FRandomStream Crossing(Seed ^ 0x26f13);
            Target=FVector(Crossing.FRandRange(665,740),(Seed&1)?-180:180,Crossing.FRandRange(420,480));
            EntrySpeed=Crossing.FRandRange(105,135);
            if(FParse::Param(FCommandLine::Get(),TEXT("RetinaChallenges")))
                Sphere->SetActorScale3D(FVector(Seed%3==0 ? .46 : .85));
        }
        // Offline object recognition pairs. No changes to the school channel.
        if(Batch && School==9 && FParse::Param(FCommandLine::Get(),TEXT("PairedRecognition")))
        {
            const FVector Origin(12,-3,452);
            const float Range=FMath::Clamp(Stats.Rate,140.f,750.f);
            const double Radius=FMath::Clamp(Stats.History[9]*.01,3.,50.);
            Target=Origin+FVector(Range,Stats.Reward,Stats.Best);
            Sphere->SetActorScale3D(FVector(Radius/50.));
            Sphere->SetActorHiddenInGame(Stats.History[11]!=0);
            Sphere->SetActorEnableCollision(false);
            if(!PairBranch) PairBranch=CreatePairBranch(GetWorld());
            const bool Occlude=Stats.History[10]!=0;
            PairBranch->SetActorHiddenInGame(!Occlude);
            PairBranch->SetActorEnableCollision(Occlude);
            const double Offset=Stats.History[10]*.01-1.;
            PairBranch->SetActorLocationAndRotation(Origin+.63*(Target-Origin+FVector(0,Offset*Radius,0)),
                FRotator(0,0,int32(Stats.Updates)-30));
            PairBranch->SetActorScale3D(FVector(.63*Radius));
            // Equal-area samples on the projected disk. Offline labels only.
            const FVector D=Target-Origin;
            FVector U,V;
            D.GetSafeNormal().FindBestAxisVectors(U,V);
            const double R=Radius/FMath::Sqrt(1.-FMath::Square(Radius/D.Size()));
            int32 Blocked=0;
            for(int I=0;I<128;++I)
            {
                const double A=2.39996323*I;
                FVector End=Target+(U*FMath::Cos(A)+V*FMath::Sin(A))*(R*FMath::Sqrt((I+.5)/128.));
                Blocked+=GetWorld()->LineTraceTestByChannel(Origin,End,ECC_Visibility,Query)?1:0;
            }
            UE_LOG(LogTemp,Display,TEXT("PAIR_SCORE %u %u %d"),Stats.Step,Stats.History[11],Blocked);
        }
        if(FParse::Param(FCommandLine::Get(),TEXT("DirectionalReefs")))
        {
            // A separate seed bit determines crossing direction.
            const FDirectionalReef G(Seed);
            if(EntrySpeed>0) Target.Y=(Seed&G.Count)?-180:180;
            if(FParse::Param(FCommandLine::Get(),TEXT("MultiReef")))
            {
                Target=MultiGoal(Seed,0.);
                UpdateSpin(Sphere.Get(),Seed,0.);
                if(StationaryGoal()) Sphere->SetActorScale3D(FVector(GoalScale(0.,Seed)));
                const FString& PathMode=ReefPath();
                UE_LOG(LogTemp,Display,TEXT("MULTI_PATH %d %s"),Seed,PathMode.IsEmpty()?TEXT("wander"):*PathMode);
                UE_LOG(LogTemp,Display,TEXT("MULTI_LAYOUT %d %d %.3f %.3f %u"),Seed,G.Open,G.X,G.Half,Stats.History[8]);
            }
            const FVector RouteStart(0,0,450), End(700,0,450);
            auto Free=[&](FVector A,FVector B)
            {
                // 18 cm sphere encloses the 14 x 3.6 x 4.5 cm half-extents.
                return !GetWorld()->SweepTestByChannel(A,B,FQuat::Identity,ECC_Pawn,
                    FCollisionShape::MakeSphere(18.f),Query);
            };
            int32 Mask=0;
            for(int32 I=0;I<G.Count;++I)
            {
                const FVector Mid=G.Center(I);
                if(Free(RouteStart,Mid) && Free(Mid,End)) Mask|=1<<I;
            }
            UE_LOG(LogTemp,Display,TEXT("REEF_ROUTES %d %d %d %d"),Seed,G.Direction,Mask,int32(Free(RouteStart,End)));
        }
        BallCenter=Target;
        BallStart=Clock;
        BallPeriod=0;
        BallAxis=FVector::ZeroVector;
        if(Motion && Clear && EntrySpeed==0)
        {
            const FVector Axes[]={FVector(0,1,0),FVector(0,0,1),FVector(0,1,1),
                FVector(0,1,-1),FVector(1,0,0),FVector(1,1,0)};
            BallAxis=Axes[Placement.RandRange(0,5)].GetSafeNormal()*(Placement.FRand()<.5f ? -15. : 15.)*Motion;
            BallPeriod=Placement.FRandRange(7.f,10.f)-Motion;
        }
        if(School>=0) UE_LOG(LogTemp,Display,TEXT("SCHOOL_TARGET seed=%d level=%d cm=%.1f,%.1f,%.1f axis=%.1f,%.1f,%.1f period=%.3f"),
            Seed,Level,Target.X,Target.Y,Target.Z,BallAxis.X,BallAxis.Y,BallAxis.Z,BallPeriod);
        Sphere->SetActorLocation(Target);
    }
    FollowLength=-1.;
    Fish->RestartFish();
    const bool PairSpecimens=FParse::Param(FCommandLine::Get(),TEXT("PairSpecimens"));
    if (School==9 && Batch && (PairSpecimens || (DepthBench && FParse::Param(FCommandLine::Get(),TEXT("RecognitionBench")))))
    {
        Sphere->SetActorHiddenInGame(true);
        if(!Specimen) Specimen=GetWorld()->SpawnActor<AActor>();
        const int32 Key=int32(Stats.Step);
        if(SpecimenKey!=Key)
        {
            SpecimenKey=Key;
            RecognitionSpecimen(Specimen.Get(),Key/1000,Key%1000,.52f);
        }
        const FQuat Rotate=FRotator(Stats.Reward,0,0).Quaternion()*FRotator(0,Stats.Best,0).Quaternion();
        Specimen->SetActorLocationAndRotation(FVector(12.+Stats.Rate,int32(Stats.History[4])-100,452.+int32(Stats.History[5])-100),Rotate);
        Exposure=FMath::Clamp(Stats.History[6]*.01f,.65f,1.35f);
        if(PairSpecimens)
        {
            // Position the identical specimen and occluder for either camera.
            const FVector Origin(12,-3,452);
            const FVector D(Stats.Rate,Stats.History[4]*.1-500,Stats.History[5]*.1-500);
            Specimen->SetActorLocation(Origin+D);
            if(!PairBranch) PairBranch=CreatePairBranch(GetWorld());
            PairBranch->SetActorEnableCollision(false);
            PairBranch->SetActorHiddenInGame(Stats.History[10]==0);
            PairBranch->SetActorLocationAndRotation(Origin+.55*(D+FVector(0,Stats.History[10]*.1-50,0)),
                FRotator(0,0,int32(Stats.Updates)-30));
            PairBranch->SetActorScale3D(FVector(14.));
        }
    }
    // Isolated offline map scoring only. No labels enter the sensor bus.
    if (School==9 && Batch && FParse::Param(FCommandLine::Get(),TEXT("MapAudit")))
    {
        const FString Prefix=FPaths::ProjectSavedDir()/FString::Printf(TEXT("MapAudit_%d"),Seed);
        TArray<uint8> Input;
        if (FFileHelper::LoadFileToArray(Input,*(Prefix+TEXT(".bin"))) && Input.Num()%16==0)
        {
            FCollisionQueryParams Query;
            Query.AddIgnoredActor(Fish.Get());
            Query.AddIgnoredActor(Sphere.Get());
            TArray<uint8> Output;
            for (int32 I=0; I<Input.Num(); I+=16)
            {
                float V[4];
                FMemory::Memcpy(V,Input.GetData()+I,16);
                const FVector Center=FVector(V[0],V[1],V[2])*100.+FVector(0,0,450);
                const float Half=V[3]*50.f;
                if (!FMath::IsFinite(Half) || Half<=0 || Half>26 || Center.ContainsNaN()) return;
                Output.Add(GetWorld()->OverlapBlockingTestByChannel(Center,FQuat::Identity,
                    ECC_Pawn,FCollisionShape::MakeBox(FVector(Half)),Query) ? 1 : 0);
            }
            FFileHelper::SaveArrayToFile(Output,*(Prefix+TEXT(".labels")));
        }
    }

    PreviousVelocity=FVector::ZeroVector;
    Travel=0;
    Episode++;
}

void ALabMode::Sample(float Dt)
{
    double T=FPlatformTime::Seconds();
    auto* Hull=CastChecked<UPrimitiveComponent>(Fish->GetRootComponent());
    FVector V=Hull->GetPhysicsLinearVelocity()*.01;
    Travel+=V.Size()*Dt;
    auto Q=Fish->GetActorQuat();
    FVector A=Q.UnrotateVector((V-PreviousVelocity)/Dt+FVector(0,0,9.81));
    PreviousVelocity=V;
    FVector W=Q.UnrotateVector(Hull->GetPhysicsAngularVelocityInRadians());
    if(EntrySpeed>0 && ((School==9 && FParse::Param(FCommandLine::Get(),TEXT("CoralCrossing")))
        || (School>=7 && FParse::Param(FCommandLine::Get(),TEXT("SwimCrossing")))))
    {
        // Score only. Sample the apparent sphere disk from both eyes, even
        // when gaze is off-axis. Never publish visibility or bearing to COL1.
        FCollisionQueryParams Query;
        Query.AddIgnoredActor(Fish.Get());
        Query.AddIgnoredActor(Sphere.Get());
        int32 Blocked=0;
        for(auto Eye : Eyes)
        {
            const FVector Origin=Eye->GetComponentLocation(), D=Target-Origin;
            FVector DiskU,DiskV;
            D.GetSafeNormal().FindBestAxisVectors(DiskU,DiskV);
            const double Physical=50.*Sphere->GetActorScale3D().X;
            const double Radius=Physical/FMath::Sqrt(1.-FMath::Square(Physical/FMath::Max(Physical+.5,D.Size())));
            for(int I=0;I<8;++I)
            for(int J=0;J<32;++J)
            {
                const double Angle=J*UE_DOUBLE_PI/32.;
                const FVector End=Target+(DiskU*FMath::Cos(Angle)+DiskV*FMath::Sin(Angle))*(Radius*(I+.99)/8.);
                FHitResult Hit;
                if(GetWorld()->LineTraceSingleByChannel(Hit,Origin,End,ECC_Visibility,Query)
                    && Hit.Distance<D.Size()-1. && Hit.GetComponent() && Hit.GetComponent()->ComponentHasTag(TEXT("CoralBranch")))
                    ++Blocked;
            }
        }
        if(FParse::Param(FCommandLine::Get(),TEXT("MultiReef")))
        {
            if(FParse::Param(FCommandLine::Get(),TEXT("OpenWater")) ||
               FParse::Param(FCommandLine::Get(),TEXT("PropulsionStudy")))
            {
                // Offline supervision only. Neither position enters shared memory.
                const FVector Body=Fish->GetActorLocation();
                UE_LOG(LogTemp,Display,TEXT("OPEN_LABEL %u %.4f %.4f %.4f %.4f %.4f %.4f"),
                    Ack,Body.X,Body.Y,Body.Z,Target.X,Target.Y,Target.Z);
            }
            if(SpinVariant!=INDEX_NONE)
            {
                const FQuat Pose=Fish->GetActorQuat();
                UE_LOG(LogTemp,Display,TEXT("PATCH_FRAME %u %.7f %.7f %.7f %.7f %.7f"),
                    Ack,GetWorld()->GetTimeSeconds(),Pose.X,Pose.Y,Pose.Z,Pose.W);
                const FVector Mark=SpinTarget::Mark(Sphere->GetActorQuat(),SpinTarget::IsRing(SpinVariant));
                UE_LOG(LogTemp,Display,TEXT("PATCH_STATE %u %.7f %.7f %.7f %.7f"),
                    Ack,Mark.X,Mark.Y,Mark.Z,SpinTarget::HalfAngle);
            }
            if(StationaryGoal())
                UE_LOG(LogTemp,Display,TEXT("MULTI_RADIUS %u %.4f"),Ack,50.*Sphere->GetActorScale3D().X);
            UE_LOG(LogTemp,Display,TEXT("MULTI_STEP %u %.3f %.3f %.3f %.3f"),Ack,
                Fish->GetActorLocation().X,Target.X,Target.Y,Target.Z);
        }
        const FRotator Bearing=(Q.UnrotateVector(Target-Fish->GetActorLocation())-FVector(12,0,2)).Rotation();
        UE_LOG(LogTemp,Display,TEXT("CORAL_SCORE %u %d %.5f %.5f"),Ack,Blocked,Bearing.Yaw,Bearing.Pitch);
    }
    FVector M=Q.UnrotateVector(FVector(22,0,-43)*1.e-6);
    Sensors[0]=20-Fish->GetActorLocation().Z*.01;
    Sensors[1]=25-.38f*Sensors[0];
    for(int i=0;i<3;i++) { Sensors[2+i]=A[i]; Sensors[5+i]=W[i]; Sensors[8+i]=M[i]; }
    FMemory::Memcpy(Sensors+11,Fish->Motors,16);
    // Only scripted study actions may explicitly omit an unused exposure.
    if(SkipImage)
    {
        Frame++;
        Publish();
        Waiting=Lockstep;
        return;
    }
    // Optional offline material pass. Keep sensor packets identical.
    const bool SurfaceStudy=Specimen && FParse::Param(FCommandLine::Get(),TEXT("SurfaceStudy"));
    TArray<uint8> Surface;
    const double EyeStart=FPlatformTime::Seconds();
    if(Warp) Warp->Begin();
    for(auto Eye : Eyes) Eye->CaptureScene();
    if(Warp) Warp->Project(Eyes[0]->TextureTarget,Eyes[1]->TextureTarget,Pixels,Exposure,Noise,
                           Noise>0 ? SensorRng.GetUnsignedInt() : 0);
    if(!SnapshotDir.IsEmpty() && (Ack!=0 || !Lockstep))
    {
        for(int i=0;i<2;++i)
        {
            TArray<FColor> Raw;
            if(Eyes[i]->TextureTarget->GameThread_GetRenderTargetResource()->ReadPixels(Raw))
                FFileHelper::SaveArrayToFile(TArrayView<const uint8>(reinterpret_cast<const uint8*>(Raw.GetData()),Raw.Num()*4),
                    *(SnapshotDir/FString::Printf(TEXT("eye-%d.bgra"),i)));
        }
        SnapshotDir.Empty();
    }
    for(int i=0;i<2;i++)
    {
        TArray<FColor> Data;
        if(Warp)
        {
            if(Batch) continue;
            Data.SetNumUninitialized(65536);
            for(int j=0;j<65536;++j)
            {
                const uint8 Shade=Pixels[i*65536+j];
                Data[j]=FColor(Shade,Shade,Shade,255);
            }
        }
        else if(!Eyes[i]->TextureTarget->GameThread_GetRenderTargetResource()->ReadPixels(Data) || Data.Num()!=65536)
        {
            UE_LOG(LogTemp,Error,TEXT("Stereo read failed"));
            return;
        }
        if(SurfaceStudy && i==0)
        {
            Surface.Append(reinterpret_cast<const uint8*>(&Ack),4);
            Surface.Append(reinterpret_cast<const uint8*>(Data.GetData()),Data.Num()*sizeof(FColor));
        }
        if(!Warp) for(int j=0;j<Data.Num();j++)
        {
            auto& C=Data[j];
            float Signal=(C.G*.6f+C.B*.4f)*Exposure;
            if(Noise>0) Signal+=SensorRng.FRandRange(-Noise,Noise);
            uint8 Y=FMath::RoundToInt(FMath::Clamp(Signal,0.f,255.f));
            Pixels[i*65536+j]=Y;
            C=FColor(Y,Y,Y,255);
        }
        if(!Batch)
        {
            static FUpdateTextureRegion2D Region(0,0,0,0,256,256);
            auto* Copy=(uint8*)FMemory::Malloc(262144);
            FMemory::Memcpy(Copy,Data.GetData(),262144);
            Feeds[i]->UpdateTextureRegions(0,1,&Region,1024,4,Copy,
                [](uint8* P,const FUpdateTextureRegion2D*){FMemory::Free(P);});
        }
    }
    if(ProfileRetina) UE_LOG(LogTemp,Display,TEXT("RETINA_WALL %.5f"),1000*(FPlatformTime::Seconds()-EyeStart));
    if(DepthBench)
    {
        // Offline pose labels stay outside the shared observation channel.
        const FVector Location=Fish->GetActorLocation()*.01;
        UE_LOG(LogTemp,Display,TEXT("ODOM_SCORE %u %.6f %.6f %.6f %.6f %.6f %.6f %.6f %.6f %.6f %.6f"),
            Ack,Location.X,Location.Y,Location.Z,Q.X,Q.Y,Q.Z,Q.W,Target.X*.01,Target.Y*.01,Target.Z*.01);
        DepthBench->CaptureScene();
        TArray<FFloat16Color> Raw;
        auto* Resource=DepthBench->TextureTarget->GameThread_GetRenderTargetResource();
        if(Resource->ReadFloat16Pixels(Raw,FReadSurfaceDataFlags(RCM_MinMax)) && Raw.Num()==65536)
        {
            TArray<float> Z;
            Z.Reserve(65537);
            Z.Add(float(Ack));
            for(const auto& C:Raw) Z.Add(C.R.GetFloat()*.01f);
            const TArrayView<const uint8> Bytes(reinterpret_cast<const uint8*>(Z.GetData()),Z.Num()*sizeof(float));
            FFileHelper::SaveArrayToFile(Bytes,*(FPaths::ProjectSavedDir()/TEXT("StereoBench.bin")));
            if(Specimen)
            {
                // A second exposure with the specimen hidden labels only visible pixels.
                DepthBench->HideActorComponents(Specimen.Get());
                DepthBench->CaptureScene();
                TArray<FFloat16Color> Background;
                if(Resource->ReadFloat16Pixels(Background,FReadSurfaceDataFlags(RCM_MinMax)) && Background.Num()==65536)
                {
                    TArray<uint8> Mask;
                    Mask.Append(reinterpret_cast<const uint8*>(&Ack),4);
                    for(int32 I=0;I<65536;++I)
                        Mask.Add(Raw[I].R.GetFloat()+.3f<Background[I].R.GetFloat()?1:0);
                    FFileHelper::SaveArrayToFile(Mask,*(FPaths::ProjectSavedDir()/TEXT("RecognitionMask.bin")));
                    if(SurfaceStudy)
                    {
                        // UE scene depth is forward distance in cm. Reconstruct local
                        // surface positions so patterns follow the mesh through turns.
                        const auto Local=DepthBench->GetComponentTransform().GetRelativeTransform(Specimen->GetActorTransform());
                        const double InvF=FMath::Tan(FMath::DegreesToRadians(DepthBench->FOVAngle*.5))/128.;
                        for(int32 I=0;I<65536;++I)
                        {
                            if(!Mask[I+4]) continue;
                            const FVector Ray(1.,(I%256-127.5)*InvF,(127.5-I/256)*InvF);
                            const FVector3f Point(Local.TransformPosition(Ray*double(Raw[I].R.GetFloat())));
                            Surface.Append(reinterpret_cast<const uint8*>(&Point),sizeof(Point));
                        }
                        FFileHelper::SaveArrayToFile(Surface,*(FPaths::ProjectSavedDir()/TEXT("RecognitionSurface.bin")));
                    }
                }
                DepthBench->HiddenComponents.Reset();
                DepthBench->HideActorComponents(Fish.Get());
            }
        }
    }
    Frame++; if((Frame==12 || Frame==100 || Frame==600) && FParse::Param(FCommandLine::Get(),TEXT("LabShot"))) FScreenshotRequest::RequestScreenshot(true);
    CaptureMs+=(FPlatformTime::Seconds()-T)*1000;
    Publish();
    Waiting=Lockstep;
}

void ALabMode::Tick(float Dt)
{
    Super::Tick(Dt);
    if(!Fish) return;
    auto* PC=GetWorld()->GetFirstPlayerController();
    double Wall=FPlatformTime::Seconds();
    if(!Ticks) Start=WindowStart=Wall;
    Ticks++;
    WindowFrames++;
    if(Wall-WindowStart>.5)
    {
        RenderFPS=WindowFrames/(Wall-WindowStart);
        WindowFrames=0;
        WindowStart=Wall;
    }
    if(KeyTest && (Ticks==8 || Ticks==110))
    {
        PC->InputKey(FInputKeyEventArgs(GetWorld()->GetGameViewport()->Viewport,
            FInputDeviceId::CreateFromInternalId(0),EKeys::W,Ticks==8?IE_Pressed:IE_Released,FPlatformTime::Cycles64()));
    }
    if(KeyTest && Ticks==100)
        UE_LOG(LogTemp,Display,TEXT("COLONY_INPUT W=%.2f thrust=%.2f X_cm=%.2f"),Fish->Commands[0],Fish->Motors[0],Fish->GetActorLocation().X);
    if(Watching && PC->WasInputKeyJustPressed(EKeys::B)) ShowBrain=!ShowBrain;
    if(Watching && PC->WasInputKeyJustPressed(EKeys::J)) SelectedUnit=(SelectedUnit+127)%128;
    if(Watching && PC->WasInputKeyJustPressed(EKeys::K)) SelectedUnit=(SelectedUnit+1)%128;
    if(PC->WasInputKeyJustPressed(EKeys::C)) Mode=(Mode+1)%5;
    if(!Watching && PC->WasInputKeyJustPressed(EKeys::R)) ResetEpisode(Seed);
    if(!Watching && PC->WasInputKeyJustPressed(EKeys::N)) ResetEpisode(Seed+1);
    if(PC->WasInputKeyJustPressed(EKeys::P)) Frozen=!Frozen;
    if(PC->WasInputKeyJustPressed(EKeys::Period)) Single=true;
    if(PC->WasInputKeyJustPressed(EKeys::F8))
        FFileHelper::SaveArrayToFile(Pixels,*(FPaths::ProjectSavedDir()/FString::Printf(TEXT("eyes-%u.g8"),Frame)));
    if(!Lockstep || Waiting) ReadAction();
    if(!Lockstep && Wall-LastAction>1) Fish->External=false;
    auto P=Fish->GetActorLocation();
    auto R=Fish->GetActorRotation();
    if(Mode==0)
    {
        R.Roll=0;
        P=FollowPosition(P,R.RotateVector(FVector(-89,24,26)),Dt);
        R.Pitch-=10;
        R.Yaw-=6;
    }
    else FollowLength=-1.;
    if(!Lockstep && Ticks==80 && FParse::Param(FCommandLine::Get(),TEXT("CameraCheck")))
        CheckCameras();
    if(Mode==1) P+=R.RotateVector(FVector(18,0,2));
    if(Mode==2) { R=FRotator(-20,Clock*25,0); P-=R.Vector()*130; }
    if(Mode==3) { P.Z+=480; R=FRotator(-90,0,0); }
    if(Mode==4)
    {
        P+=R.RotateVector(FVector(7,42,4));
        R=(Fish->GetActorLocation()-P).Rotation();
        R.Yaw+=6;
    }
    View->GetCameraComponent()->SetFieldOfView(Mode==4 ? 68.f : 90.f);
    View->SetActorLocationAndRotation(P,R);
    if(!UGameplayStatics::IsGamePaused(this))
    {
        Clock+=Dt;
        if(EntrySpeed>0)
        {
            if(FParse::Param(FCommandLine::Get(),TEXT("MultiReef")))
            {
                Target=MultiGoal(Seed,Clock-BallStart);
                UpdateSpin(Sphere.Get(),Seed,Clock-BallStart);
                if(StationaryGoal()) Sphere->SetActorScale3D(FVector(GoalScale(Clock-BallStart,Seed)));
            }
            else
            {
            // Start outside both eyes, travel laterally, then hold off-center.
            const double Limit=FParse::Param(FCommandLine::Get(),TEXT("CoralCrossing")) ? 620. : 130.;
            const double Age=FMath::Max(0.,Clock-BallStart-.25);
            const double TravelCm=FParse::Param(FCommandLine::Get(),TEXT("SwimCrossing"))
                ? FMath::Min(235.,Age*EntrySpeed)+10.*FMath::Max(0.,Age-235./EntrySpeed)
                : FMath::Min(Age*EntrySpeed,Limit);
            Target.Y=BallCenter.Y-FMath::Sign(BallCenter.Y)*TravelCm;
            }
            Sphere->SetActorLocation(Target);
        }
        else if(BallPeriod>0)
        {
            Target=BallCenter+BallAxis*FMath::Sin(2.*PI*(Clock-BallStart)/BallPeriod);
            Sphere->SetActorLocation(Target);
        }

        if(FParse::Param(FCommandLine::Get(),TEXT("RetinaMotion")) &&
           FParse::Param(FCommandLine::Get(),TEXT("RetinaChart")))
        {
            Sphere->SetActorEnableCollision(false);
            Sphere->SetActorScale3D(FVector(.08));
            Sphere->SetActorLocation(FVector(152,108.*FMath::Sin(PI*(Clock-BallStart)),426));
        }
        if(Clock>=Deadline)
        {
            Sample(Clock-Last);
            Last=Clock; Deadline=FMath::Max(Deadline+.05,Clock+.0001);
            Single=false;
        }
    }
    bool Hold=Waiting || (Frozen&&!Single);
    if(Hold && Batch) FPlatformProcess::SleepNoStats(.001f);
    if(Hold!=UGameplayStatics::IsGamePaused(this)) UGameplayStatics::SetGamePaused(this,Hold);
    if(School>=0 && Batch && Stats.Stage==2 && Waiting) FPlatformMisc::RequestExit(false);
    if(Duration>0 && Wall-Start>=Duration)
    {
        UE_LOG(LogTemp,Display,TEXT("COLONY_BENCH wall=%.3f fps=%.2f sim=%.3f pairs=%u pairs_s=%.2f capture_ms=%.3f travel_m=%.3f"),Wall-Start,Ticks/(Wall-Start),Clock,Frame,Frame/(Wall-Start),CaptureMs/FMath::Max(Frame,1u),Travel);
        FPlatformMisc::RequestExit(false);
    }
}
