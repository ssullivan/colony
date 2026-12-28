#include "LabMode.h"
#include "Swimmer.h"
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

void BuildReef(UWorld*, int32);
void SetBeacon(AStaticMeshActor*,int32);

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
        Eye->TextureTarget->InitCustomFormat(256,256,PF_B8G8R8A8,false);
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
    if(Bus) { FMemory::Memzero(Bus,131328); if(School>=0) FMemory::Memcpy(Bus+80,"SCH2",4); if(Study) FMemory::Memcpy(Bus+80,"STU1",4); if(Watching) FMemory::Memcpy(Bus+76,"TRN1",4); FMemory::Memcpy(Bus,"COL1",4); }
    if(Lockstep) { FApp::SetFixedDeltaTime(1./60); FApp::SetUseFixedTimeStep(true); }
    Start=FPlatformTime::Seconds();
    UE_LOG(LogTemp,Display,TEXT("Colony ready seed=%d shared=%d"),Seed,Bus!=nullptr);
}

void ALabMode::EndPlay(const EEndPlayReason::Type Reason)
{
    if(Bus) { FMemory::Memzero(Bus,4); UnmapViewOfFile(Bus); }
    CloseBrain();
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
    if(Packet.ResetFlag) ResetEpisode(Packet.NewSeed);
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
        if(School>=0) SetBeacon(Sphere.Get(),int32(FMath::Min(192u,Stats.History[8])));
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
            const double Radius=42.5/FMath::Sqrt(1.-FMath::Square(42.5/FMath::Max(43.,D.Size())));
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
    for(auto Eye : Eyes) Eye->CaptureScene();
    for(int i=0;i<2;i++)
    {
        TArray<FColor> Data;
        if(!Eyes[i]->TextureTarget->GameThread_GetRenderTargetResource()->ReadPixels(Data) || Data.Num()!=65536)
        {
            UE_LOG(LogTemp,Error,TEXT("Stereo read failed"));
            return;
        }
        for(int j=0;j<Data.Num();j++)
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
            // Start outside both eyes, travel laterally, then hold off-center.
            const double Limit=FParse::Param(FCommandLine::Get(),TEXT("CoralCrossing")) ? 620. : 130.;
            const double Age=FMath::Max(0.,Clock-BallStart-.25);
            const double TravelCm=FParse::Param(FCommandLine::Get(),TEXT("SwimCrossing"))
                ? FMath::Min(235.,Age*EntrySpeed)+10.*FMath::Max(0.,Age-235./EntrySpeed)
                : FMath::Min(Age*EntrySpeed,Limit);
            Target.Y=BallCenter.Y-FMath::Sign(BallCenter.Y)*TravelCm;
            Sphere->SetActorLocation(Target);
        }
        else if(BallPeriod>0)
        {
            Target=BallCenter+BallAxis*FMath::Sin(2.*PI*(Clock-BallStart)/BallPeriod);
            Sphere->SetActorLocation(Target);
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
