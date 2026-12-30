#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "LabMode.generated.h"

UCLASS()
class ALabMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    ALabMode();
    void BeginPlay() override;
    void Tick(float Dt) override;
    void EndPlay(const EEndPlayReason::Type Reason) override;
    UPROPERTY() TObjectPtr<class ASwimmer> Fish;
    UPROPERTY() TObjectPtr<class ACameraActor> View;
    UPROPERTY() TArray<TObjectPtr<class USceneCaptureComponent2D>> Eyes;
    UPROPERTY() TArray<TObjectPtr<UTexture2D>> Feeds;
    UPROPERTY() TObjectPtr<class USceneCaptureComponent2D> DepthBench;
    TArray<uint8> Pixels;
    TSharedPtr<struct FWarpedEye> Warp;
    FString SnapshotDir;
    bool ProfileRetina=false;
    double RenderFPS=0, WindowStart=0; uint32 WindowFrames=0, Ticks=0;
    float Exposure=1, Noise=0;
    bool KeyTest=false, Watching=false;
    UPROPERTY() TObjectPtr<AActor> PairBranch;
    UPROPERTY() TObjectPtr<AActor> Specimen;
    int32 SpecimenKey=-1;
    UPROPERTY() TObjectPtr<class AStaticMeshActor> Sphere;
    struct FTrainingStats
    {
        uint32 Stage=0, Step=0, Budget=0, Attempt=0, Updates=0, Wins=0, Completed=0;
        float Reward=0, Best=0, Rate=0;
        uint32 History[12]{};
    } Stats;
    struct FBrainPacket
    {
        uint32 Magic=0, Pair=0, Channels[3]{};
        float Units[4][128]{};
        uint8 Maps[3][4096]{};
    } Brain;
    UPROPERTY() TObjectPtr<UTexture2D> Cortex;
    enum { TraceLength=101 };
    float Trace[TraceLength][128]{};
    int32 HistoryCount=0, Head=0, SelectedUnit=0;
    bool ShowBrain=true;
    void* BrainMapping=nullptr;
    uint8* BrainBus=nullptr;
    void OpenBrain();
    void CloseBrain();
    void ReceiveBrain(bool ResetPacket);
    FRandomStream SensorRng;
    float Sensors[15]{};
    int32 Seed=42, Mode=0;
    uint32 Frame=0, Ack=0, Episode=1;
    double Last=0, Deadline=.049999, Start=0, LastAction=-10, Duration=0, CaptureMs=0, Clock=0, Travel=0;
    FVector BallCenter{}, BallAxis{};
    double BallStart=0, BallPeriod=0, EntrySpeed=0;
    FVector PreviousVelocity{}, Target{700,0,450};
    int32 School=-1;
    float EyeToe=0.f, EyePose[2]{};
    bool Study=false, SkipImage=false;
    bool Lockstep=false, Waiting=false, Frozen=false, Single=false, Batch=false;
    uint8* Bus=nullptr;
    void* RetinaMapping=nullptr;
    void* Mapping=nullptr;
    double FollowLength=-1.;
    FVector FollowPosition(FVector Origin, FVector Offset, float Dt);
    void CheckCameras();
    void Sample(float Dt);
    void Publish();
    void ReadAction();
    void Generate();
    void ResetEpisode(int32 NewSeed);
};

UCLASS()
class ALabHUD : public AHUD
{
    GENERATED_BODY()
public:
    void DrawHUD() override;
    void DrawBrain(ALabMode* Lab,float Scale);
};
