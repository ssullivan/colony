#include "LabMode.h"
#include "Swimmer.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Engine/Engine.h"
#include "Materials/MaterialInstanceDynamic.h"

FVector ALabMode::FollowPosition(FVector Origin, FVector Offset, float Dt)
{
    // Retract immediately. Ease back out only as far as the current sweep allows.
    const double Radius=5.;
    FCollisionQueryParams Query(SCENE_QUERY_STAT(ColonyFollow),false,Fish);
    FHitResult Hit;
    const bool Blocked=GetWorld()->SweepSingleByChannel(Hit,Origin,Origin+Offset,
        FQuat::Identity,ECC_Camera,FCollisionShape::MakeSphere(Radius),Query);
    const double Limit=Blocked ? FMath::Max(0.,Hit.Distance-1.) : double(Offset.Size());
    if(FollowLength<0 || Limit<=FollowLength) FollowLength=Limit;
    else FollowLength=FMath::FInterpTo(FollowLength,Limit,double(Dt),8.);
    return Origin+Offset.GetSafeNormal()*FollowLength;
}

// Standalone optical and collision fixture. Never run during policy collection.
void ALabMode::CheckCameras()
{
    const FVector Origin=Fish->GetActorLocation();
    const FVector Offset(-89,24,26);
    auto* Fixture=GetWorld()->SpawnActor<AStaticMeshActor>(Origin+Offset*.5,FRotator::ZeroRotator);
    auto* Cube=Fixture->GetStaticMeshComponent();
    Cube->SetMobility(EComponentMobility::Movable);
    Cube->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube")));
    Cube->SetWorldScale3D(FVector(.2,.6,.6));
    Cube->SetCollisionProfileName(TEXT("BlockAll"));
    const double Blocked=(FollowPosition(Origin,Offset,.016f)-Origin).Size();
    Cube->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    const double First=(FollowPosition(Origin,Offset,.016f)-Origin).Size();
    for(int i=0;i<90;++i) FollowPosition(Origin,Offset,.016f);
    // Project the X clearance onto the oblique path to the camera.
    const double Expected=Offset.Size()*.5-(10.+5.)/FMath::Abs(Offset.GetSafeNormal().X)-1.;
    const bool SweepOK=FMath::Abs(Blocked-Expected)<.2 && First>Blocked && First<Offset.Size()
                       && FMath::Abs(FollowLength-Offset.Size())<.1;
    UE_LOG(LogTemp,Display,TEXT("FOLLOW_CHECK blocked=%.2f first=%.2f restored=%.2f desired=%.2f pass=%d"),
        Blocked,First,FollowLength,Offset.Size(),SweepOK);

    // With parallel eyes, a thin black card covers both images just beyond
    // the near plane and disappears just inside it.
    Cube->SetCastShadow(false);
    Cube->SetWorldScale3D(FVector(.001,.2,.2));
    auto* Black=Cube->CreateDynamicMaterialInstance(0,LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")));
    if(Black) Black->SetVectorParameterValue(TEXT("Color"),FLinearColor::Black);
    double Background[2]{};
    bool OpticsOK=FMath::IsNearlyEqual(GNearClippingPlane,.5f);
    for(double Depth : {.35,.65})
    {
        const FVector Center=(Eyes[0]->GetComponentLocation()+Eyes[1]->GetComponentLocation())*.5;
        Fixture->SetActorLocationAndRotation(Center+Eyes[0]->GetForwardVector()*Depth,Eyes[0]->GetComponentQuat());
        Sample(.05f);
        for(int Eye=0;Eye<2;++Eye)
        {
            double Mean=0;
            for(int I=0;I<65536;++I) Mean+=Pixels[Eye*65536+I]/65536.;
            if(Depth<.5) Background[Eye]=Mean;
            else OpticsOK &= Background[Eye]-Mean>50 && FMath::IsNearlyEqual(Eyes[Eye]->CustomNearClippingPlane,.5f);
            UE_LOG(LogTemp,Display,TEXT("EYE_CHECK eye=%d global_cm=%.3f near_cm=%.3f card_cm=%.2f mean=%.2f"),
                Eye,GNearClippingPlane,Eyes[Eye]->CustomNearClippingPlane,Depth,Mean);
        }
    }
    Fixture->Destroy();
    UE_LOG(LogTemp,Display,TEXT("CAMERA_CHECK follow=%d stereo=%d"),SweepOK,OpticsOK);
}
