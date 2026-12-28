#include "CoreMinimal.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

void BuildArchFace(AActor*, const TArray<FTransform>&, UMaterialInterface*);
void GrowOutcrop(AActor*, FVector, double, int32, int32, UMaterialInterface*, UMaterialInterface*);

void BuildReef(UWorld* World, int32 Seed)
{
    FRandomStream Stream(Seed);
    auto Range = [&](float A, float B) { return Stream.FRandRange(A, B); };
    float Density = 0.76f;
    float Complexity = 1.f;
    FParse::Value(FCommandLine::Get(), TEXT("Turbidity="), Density);
    FParse::Value(FCommandLine::Get(), TEXT("ReefDensity="), Complexity);
    Complexity = FMath::Clamp(Complexity, 0.f, 3.f);

    AActor* Reef = World->SpawnActor<AActor>();
    Reef->Tags.Add(TEXT("ColonyReef"));
    USceneComponent* Root = NewObject<USceneComponent>(Reef);
    Reef->SetRootComponent(Root);
    Root->RegisterComponent();

    auto Light = [&](FRotator Rotation, FLinearColor Tint, float Lux, bool Shadows)
    {
        auto* Sun = NewObject<UDirectionalLightComponent>(Reef);
        Sun->SetMobility(EComponentMobility::Movable);
        Sun->SetupAttachment(Root);
        Sun->SetRelativeRotation(Rotation);
        Sun->SetLightColor(Tint);
        Sun->SetIntensity(Lux); Sun->SetForwardShadingPriority(Shadows ? 1 : 0);
        Sun->SetCastShadows(Shadows);
        Sun->RegisterComponent();
    };
    Light({-56, 144, 0}, {0.56f, 0.95f, 1.f}, 5.f, true);
    Light({19, -42, 0}, {0.21f, 0.68f, 1.f}, 1.4f, false);
    auto* Fog = NewObject<UExponentialHeightFogComponent>(Reef);
    Fog->SetupAttachment(Root);
    Fog->SetRelativeLocation(FVector(0,0,600));
    Fog->SetFogDensity(FMath::Clamp(Density, 0.02f, 5.f));
    Fog->SetFogHeightFalloff(0.68f);
    Fog->SetFogInscatteringColor({0.009f,0.145f,0.22f});
    Fog->SetDirectionalInscatteringColor({0.045f,0.42f,0.47f});
    Fog->SetDirectionalInscatteringExponent(3.f);
    Fog->SetDirectionalInscatteringStartDistance(40.f);
    Fog->RegisterComponent();

    auto* Ball = LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    auto* Box = LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube"));
    auto* Base = LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    check(Ball && Box && Base);

    // Register each batch only after generation to build its render data once.
    using FBatch = UInstancedStaticMeshComponent;
    TArray<FBatch*> Batches;
    auto Batch = [&](UStaticMesh* Shape, FLinearColor Color, bool Solid)
    {
        auto* Group = NewObject<FBatch>(Reef);
        Group->SetupAttachment(Root);
        Group->SetStaticMesh(Shape);
        Group->SetCollisionProfileName(Solid ? TEXT("BlockAll") : TEXT("NoCollision"));
        Group->SetGenerateOverlapEvents(false);
        Group->SetCastShadow(Solid);
        auto* Material = UMaterialInstanceDynamic::Create(Base, Group);
        Material->SetVectorParameterValue(TEXT("Color"), Color);
        Group->SetMaterial(0, Material);
        Batches.Add(Group);
        return Group;
    };
    auto Add = [](FBatch* Group, FVector Center, FVector Size, FRotator Rot = FRotator::ZeroRotator)
    {
        Group->AddInstance(FTransform(Rot, Center, Size / 100.));
    };

    auto* Limits = Batch(Box, {0.014f,0.12f,0.19f}, true);
    Limits->SetCastShadow(false);
    for (int Side : {-1, 1})
    {
        Add(Limits, FVector(2550*Side,0,1000), {100,5000,2000});
        Add(Limits, FVector(0,2550*Side,1000), {5000,100,2000});
    }
    auto* Surface = Batch(Box, {0.11f,0.64f,0.72f}, true);
    Surface->SetCastShadow(false);
    Add(Surface, {0,0,2050}, {5000,5000,100});
    auto* Sand = Batch(Box, {0.76f,0.62f,0.39f}, true);
    if (auto* SandMaterial = LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Art/M_Sand.M_Sand"),nullptr,LOAD_NoWarn))
        Sand->SetMaterial(0, SandMaterial);
    Add(Sand,{0,0,-50},{5000,5000,100});
    // Overlapping tilted sand shelves with aligned ripple crests.
    const float Phase = Range(0, 6.28f);
    auto Height = [Phase](double X, double Y)
    {
        return 82 + 32*FMath::Sin(X/360 + Phase) + 22*FMath::Cos(Y/260 + Phase);
    };
    for (int I=-12; I<=12; ++I)
    for (int J=-12; J<=12; ++J)
    {
        const double X = I*200., Y = J*200.;
        const double H = Height(X,Y);
        const double Pitch = FMath::RadiansToDegrees((Height(X+100,Y)-Height(X-100,Y))/200.);
        const double Roll = FMath::RadiansToDegrees((Height(X,Y+100)-Height(X,Y-100))/200.);
        Add(Sand,{X,Y,H-85},{228,228,170},{Pitch,0,-Roll});
    }

    FBatch* Stone[] = {Batch(Ball,{0.085f,0.11f,0.14f},true),
                        Batch(Ball,{0.23f,0.22f,0.19f},true),
                        Batch(Ball,{0.14f,0.23f,0.22f},true)};
    if (auto* RockMaterial = LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Art/M_Rock.M_Rock"),nullptr,LOAD_NoWarn))
        for (auto* Group : Stone)
            Group->SetMaterial(0, RockMaterial);
    auto* Moss = Batch(Ball,{0.13f,0.32f,0.095f},false);
    for (int I=0; I<115*Complexity; ++I)
    {
        const float X = Range(-2280,2280);
        const float Y = Range(-2280,2280);
        if (FMath::Abs(Y)<490 && X>-850 && X<2000) continue;
        const double H = Height(X,Y);
        const double D = Range(90,385);
        for (int J=0; J<4; ++J)
        {
            const double Size = J==0 ? D : D*Range(0.12f,0.56f);
            FVector P(X+Range(-120,120),Y+Range(-120,120),H+Size*0.13);
            const FRotator Tilt(Range(-15,15),Range(0,360),Range(-16,16));
            Add(Stone[Stream.RandRange(0,2)],P,FVector(Size*1.28,Size*0.85,Size),Tilt);
            Add(Moss,P+Tilt.RotateVector(FVector(0,0,Size*0.43)),FVector(Size*0.84,Size*0.51,Size*0.16),Tilt);
        }
    }
    // A series of stone arches beyond the target, with a clear axial passage.
    TArray<FTransform> Blocks;
    for (int I=0; I<5; ++I)
    {
        auto ArchStone = [&](FBatch* Group, FVector Center, FVector Diameter, FRotator Tilt)
        {
            if(I<2) Blocks.Emplace(Tilt,Center,Diameter);
            else Add(Group,Center,Diameter,Tilt);
        };
        const double X = 1150+I*165;
        for (int Side : {-1,1})
        for (int J=0; J<5; ++J)
        {
            const double Y = Side*((J<3 ? 285 : 198) + Range(-22,35));
            const FVector Center(X+Range(-58,58),Y,120+J*138+Range(-24,24));
            const FRotator Angle(Range(-28,28),Range(-36,36),Range(-16,16));
            ArchStone(Stone[(I+J)%3], Center,FVector(Range(265,390),Range(215,308),Range(190,285)),Angle);
            // Fractured outcrops break up the arch silhouette.
            ArchStone(Stone[J%3],Center+FVector(-89,Side*83,54),FVector(215,210,Range(190,370)),Angle);
        }
        ArchStone(Stone[I%3],FVector(X,Range(-48,48),Range(697,758)),FVector(310,445,212),FRotator(Range(-18,18),Range(-19,19),0));
    }
    BuildArchFace(Reef,Blocks,Stone[0]->GetMaterial(0));
    auto* Gate = Batch(Box,{1.f,0.43f,0.055f},true);
    for (int Side : {-1,1})
    {
        Add(Gate,FVector(-1220,Side*164,450),{20,16,344});
        Add(Gate,FVector(-1220,0,450+Side*164),{20,312,16});
    }

    FBatch* Blade[] = {Batch(Ball,{0.024f,0.26f,0.135f},false),
                       Batch(Ball,{0.24f,0.58f,0.095f},false),
                       Batch(Ball,{0.87f,0.16f,0.069f},true)};

    Blade[2]->ComponentTags.Add(TEXT("CoralBranch"));
    if(Complexity>0 && !FParse::Param(FCommandLine::Get(),TEXT("OpenLane")))
    {
        // Keep the approach clear of rock at swimming depth. Only coral reaches it.
        FRandomStream Lane(Seed);
        const double X=Lane.FRandRange(330,410);
        const double Y=Lane.FRandRange(-5,5);
        if(FParse::Param(FCommandLine::Get(),TEXT("CoralCrossing")))
            GrowOutcrop(Reef,{161,3*Y,367},Height(161,3*Y),-3,Seed,Stone[0]->GetMaterial(0),Base);
        else if(FParse::Param(FCommandLine::Get(),TEXT("SwimCrossing")))
            GrowOutcrop(Reef,{X,Y,375},Height(X,Y),-3,Seed,Stone[0]->GetMaterial(0),Base);
        else
            GrowOutcrop(Reef,{X,Y,365},Height(X,Y),(Seed&1)?-2:-1,Seed,Stone[0]->GetMaterial(0),Base);
    }
    for (int I=0; I<8*Complexity; ++I)
    {
        const int Side = I%2 ? 1 : -1;
        const double X = 285+I*100+Range(-35,35);
        const double Y = Side*Range(267,355);
        const double Crown = Range(345,520);
        GrowOutcrop(Reef,{X,Y,Crown},Height(X,Y),I,Stream.GetCurrentSeed(),Stone[0]->GetMaterial(0),Base);
    }
    for (int I=0; I<72*Complexity; ++I)
    {
        const float X = Range(-2300,2300);
        const float Y = Range(-2300,2300);
        if (FMath::Abs(Y)<240 && X>-1500 && X<2050) continue;
        const double Z = Height(X,Y)-20;
        const bool Coral = I%5==0;
        const double Length = Coral ? 110. : Range(165,725);
        const int Stems = Stream.RandRange(2,5);
        for (int J=0; J<Stems; ++J)
        {
            const double L = Length*Range(0.48f,1.f);
            const double Lean = Range(-16,16);
            const double Yaw = J*120.+Range(-44,44);
            const FRotator Tilt(Lean,Yaw,0);
            const FVector Foot(X+Range(-30,30),Y+Range(-30,30),Z);
            const FVector Stem = Tilt.RotateVector(FVector(0,0,L));
            Add(Blade[Coral ? 2 : J%2],Foot+Stem*0.5,FVector(19,8,L),Tilt);
            for (int K=1; K<5; ++K)
            {
                const FRotator Bend(Lean+(K%2?1:-1)*Range(22,55),Yaw+K*32,0);
                const double Reach = L*Range(0.07f,0.15f);
                const FVector Leaf = Bend.RotateVector(FVector(0,0,Reach));
                Add(Blade[Coral ? 2 : (J+K)%2],Foot+Stem*(K*0.19)+Leaf,FVector(Range(10,26),6,Reach*2.2),Bend);
            }
        }
    }
    auto* Silt = Batch(Box,{0.69f,0.91f,0.81f},false);
    for (int I=0; I<1200*Complexity; ++I)
        Add(Silt,FVector(Range(-2100,2100),Range(-2100,2100),Range(125,1850)),FVector(Range(0.6f,2.4f)));
    for (FBatch* Group : Batches)
        Group->RegisterComponent();
}
