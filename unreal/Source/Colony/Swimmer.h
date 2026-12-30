#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "Swimmer.generated.h"

class UBoxComponent;
class UStaticMeshComponent;

UCLASS()
class ASwimmer : public APawn
{
    GENERATED_BODY()
public:
    ASwimmer();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void NotifyHit(UPrimitiveComponent* Mine, AActor* Other,
        UPrimitiveComponent* OtherComp, bool bSelfMoved, FVector HitLocation,
        FVector HitNormal, FVector NormalImpulse, const FHitResult& Hit) override;

    // Normalized thrust, roll, pitch and yaw in Unreal rotator convention.
    float Motors[4]{};
    float Commands[4]{};
    // Experimental effective translational resistance. The controller only
    // observes the resulting motion through its ordinary sensors.
    double DragScale = 1.;
    double DriveScale = 1.;
    FVector FlowBias = FVector::ZeroVector;
    float PectoralDemand = 0.f;
    float Pectoral = 0.f;
    uint32 Collisions = 0;
    bool External = false;
    void RestartFish();
    FVector Current() const;

private:
    UPROPERTY()
    TObjectPtr<UBoxComponent> Hull;
    UPROPERTY()
    TObjectPtr<USceneComponent> Tail;
    UPROPERTY()
    TArray<TObjectPtr<USceneComponent>> PectoralRoots;
    void ReadControls();
    void BuildShell();
    double LastContact = -1.0;
    float Phase = 0.f;
};
