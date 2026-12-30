#include "Swimmer.h"
#include "SpinTarget.h"
#include "ProceduralMeshComponent.h"

#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInstanceDynamic.h"

ASwimmer::ASwimmer()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickGroup = TG_PrePhysics;
    AutoPossessPlayer = EAutoReceiveInput::Player0;
    Hull = CreateDefaultSubobject<UBoxComponent>(TEXT("PressureHull"));
    SetRootComponent(Hull);
    Hull->InitBoxExtent(FVector(14, 3.6, 4.5));
    Hull->SetCollisionProfileName(TEXT("PhysicsActor"));
    Hull->SetNotifyRigidBodyCollision(true);
    Hull->SetEnableGravity(true);
    Hull->SetLinearDamping(0.f);
    Hull->SetAngularDamping(0.f);
    Hull->SetSimulatePhysics(true);
    Hull->BodyInstance.bUseCCD=true;
    Tail = CreateDefaultSubobject<USceneComponent>(TEXT("TailPivot"));
    Tail->SetupAttachment(Hull);
    Tail->SetRelativeLocation(FVector(-8, 0, 0));
}

void ASwimmer::BeginPlay()
{
    Super::BeginPlay();
    Hull->SetMassOverrideInKg(NAME_None, 0.9f);
    float Scale = 1.f;
    if (FParse::Value(FCommandLine::Get(), TEXT("DragScale="), Scale) && FMath::IsFinite(Scale))
        DragScale = FMath::Clamp(double(Scale), .5, 2.5);
    UE_LOG(LogTemp, Display, TEXT("COLONY_DRAG %.6f"), DragScale);
    BuildShell();
}

void ASwimmer::BuildShell()
{
    auto* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    auto* Paint = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    if (!Sphere || !Paint) return;

    const auto Finish = [this, Paint](FLinearColor Color)
    {
        auto* Material = UMaterialInstanceDynamic::Create(Paint, this);
        Material->SetVectorParameterValue(TEXT("Color"), Color);
        return Material;
    };
    auto* Ivory = Finish({0.88f, 0.91f, 0.78f});
    auto* Ink = Finish({0.009f, 0.021f, 0.039f});
    auto* Copper = Finish({1.f, 0.25f, 0.018f});
    auto* Gold = Finish({1.f, 0.66f, 0.05f});
    auto* Glass = Finish({0.02f, 0.75f, 0.88f});

    // Swept body with an elliptical cross section and a rounded forehead.
    auto* Jade = Finish({0.008f, 0.48f, 0.41f});
    auto* Aqua = Finish({0.05f, 0.95f, 0.73f});
    auto* Red = Finish({0.93f, 0.045f, 0.014f});
    auto* Blue = Finish({0.005f, 0.14f, 0.21f});
    auto* Skin = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Art/M_Fish.M_Fish"));
    const auto Surface = [this](USceneComponent* Parent, UMaterialInterface* Mat,
        int32 Nx, int32 Ny, auto Position, bool bBody = false)
    {
        auto* Mesh = NewObject<UProceduralMeshComponent>(this);
        Mesh->SetupAttachment(Parent);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->RegisterComponent();
        TArray<FVector> Vertices, Normals;
        TArray<FVector2D> UVs;
        TArray<int32> Indices;
        for (int32 Ix = 0; Ix <= Nx; ++Ix)
        for (int32 Iy = 0; Iy <= Ny; ++Iy)
        {
            const double U = double(Ix)/Nx, V = double(Iy)/Ny;
            const FVector P = Position(U,V);
            const FVector Du = Position(FMath::Min(U+0.001,1.),V) - Position(FMath::Max(U-0.001,0.),V);
            const FVector Dv = Position(U,V+0.001) - Position(U,V-0.001);
            const int32 A = Vertices.Add(P), B = A + Ny + 1;
            UVs.Add(FVector2D(U, 0.5 - 0.1*P.Z));
            Normals.Add((Du ^ Dv).GetSafeNormal(1.e-22));
            if (Ix < Nx && Iy < Ny)
            {
                Indices.Append({A,A+1,B,B,A+1,B+1});
                if (!bBody) Indices.Append({A,B,A+1,B,B+1,A+1});
            }
        }
        Mesh->CreateMeshSection(0,Vertices,Indices,Normals,UVs,TArray<FColor>(),TArray<FProcMeshTangent>(),false);
        Mesh->SetMaterial(0,Mat);
    };
    const auto Profile = [](double U)
    {
        // Interpolate height, beam and midline through measured design stations.
        static const FVector Stations[] = {
            {1.12,.54,0},{1.43,.93,0},{2.38,1.63,.05},{3.51,2.37,.12},
            {4.37,3.03,.19},{4.78,3.48,.16},{4.87,3.65,.07},{4.62,3.58,.04},
            {4.18,3.28,.02},{3.64,2.85,-.02},{2.92,2.34,-.18},{1.86,1.65,-.46},{.02,.02,-.85}};
        const int32 I = FMath::Min(11,int32(U*12));
        const double T = U*12-I;
        return FMath::CubicInterp(Stations[I], (Stations[I+1]-Stations[FMath::Max(0,I-1)])*.5,
            Stations[I+1], (Stations[FMath::Min(12,I+2)]-Stations[I])*.5, T);
    };
    Surface(Hull.Get(),Skin ? Skin : Jade,96,56,[&](double U,double V)
    {
        const FVector R = Profile(U);
        return FVector(-8.+23.*U,R.Y*FMath::Sin(2.*PI*V),R.Z+R.X*FMath::Cos(2.*PI*V));
    },true);

    // A fan is made of interlocking strips with a narrow contrasting outer rim.
    const auto Fan = [&](USceneComponent* Parent, auto Shape, int32 Rays,
        UMaterialInterface* Membrane, UMaterialInterface* Rib, UMaterialInterface* Rim)
    {
        const auto Strip = [&](double L,double R,double Start,double End, UMaterialInterface* Mat)
        {
            Surface(Parent,Mat,8,4,[&](double U,double V)
            {
                return Shape(L+(R-L)*U,Start+(End-Start)*V);
            });
        };
        for (int32 I=0; I<Rays; ++I)
        {
            Strip(double(I)/Rays,(I+.16)/Rays,0.,.91,Rib);
            Strip((I+.16)/Rays,double(I+1)/Rays,0.,.91,Membrane);
            Strip(double(I)/Rays,double(I+1)/Rays,.91,1.,Rim);
        }
    };
    Fan(Tail.Get(),[](double U,double V)
    {
        const double T = 2.*U-1.;
        return FVector(.6-V*(5.+2.65*T*T), .23*FMath::Sin(PI*V),
            T*(1.02+V*(3.05+1.45*T*T)));
    },12,Jade,Copper,Aqua);
    Fan(Hull.Get(),[&](double U,double V)
    {
        const double X = -5.+14.8*U;
        const FVector R = Profile((X+8.)/23.);
        return FVector(X-V*(3.3-2.*U),.1*FMath::Sin(PI*U),
            R.Z+R.X-.35+V*(2.5-1.8*U+.35*FMath::Sin(PI*U)));
    },14,Red,Gold,Copper);
    Fan(Hull.Get(),[&](double U,double V)
    {
        const double X = -5.+7.8*U;
        const FVector R = Profile((X+8.)/23.);
        return FVector(X-2.2*V,0.,R.Z-R.X+.25-V*(1.95-1.5*U));
    },8,Jade,Blue,Copper);

    // Dimensions are diameters in cm. The shell is cosmetic, with one rigid hull.
    const auto Panel = [this, Sphere](FVector P, FVector Size, UMaterialInterface* Material,
        FRotator Rotation = FRotator::ZeroRotator, bool bTail = false)
    {
        auto* Part = NewObject<UStaticMeshComponent>(this);
        Part->SetupAttachment(bTail ? static_cast<USceneComponent*>(Tail.Get()) : Hull.Get());
        Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Part->SetCanEverAffectNavigation(false);
        Part->SetStaticMesh(Sphere);
        Part->SetMaterial(0, Material);
        Part->SetRelativeLocationAndRotation(P, Rotation);
        Part->SetRelativeScale3D(Size / 100.);
        Part->RegisterComponent();
    };
    Panel({14.45,0,-.67},{1.22,2.58,.95},Jade);
    Panel({14.42,0,-1.17},{1.24,2.44,.64},Glass);
    Panel({14.82,0,-.96},{.58,2.12,.13},Ink);
    for (double Side : {-1., 1.})
    {
        auto* Pivot = NewObject<USceneComponent>(this);
        Pivot->SetupAttachment(Hull);
        Pivot->SetRelativeLocation(FVector(6.,Side*3.32,-.46));
        Pivot->RegisterComponent();
        PectoralRoots.Add(Pivot);
        Fan(Pivot,[Side](double U,double V)
        {
            return FVector(-V*(4.9+1.1*FMath::Sin(PI*U)),Side*(V*(2.45-U)+.55*FMath::Sin(PI*V)),
                -.50+U+V*(3.2*U-2.6));
        },7,Jade,Blue,Aqua);
        const FRotator Tilt(0,-Side*15.,-Side*19.);
        Panel({10.26,Side*2.31,1.5}, {1.95,.63,1.95}, Blue,Tilt);
        Panel({10.31,Side*2.51,1.57}, {1.59,.65,1.59}, Gold,Tilt);
        Panel({10.36,Side*2.69,1.63}, {1.16,.64,1.16}, Ink,Tilt);
        Panel({10.55,Side*2.94,1.86}, {.21,.13,.21}, Ivory,Tilt);
    }
}

void ASwimmer::ReadControls()
{
    auto* PC = Cast<APlayerController>(GetController());
    const auto Axis = [PC](FKey Positive, FKey Negative, FKey Stick)
    {
        if (!PC) return 0.f;
        const float Value = PC->GetInputAnalogKeyState(Stick);
        return float(PC->IsInputKeyDown(Positive)) - float(PC->IsInputKeyDown(Negative))
            + (FMath::Abs(Value) > 0.12f ? Value : 0.f);
    };
    Commands[0] = Axis(EKeys::W, EKeys::S, EKeys::Gamepad_LeftY);
    Commands[1] = Axis(EKeys::E, EKeys::Q, EKeys::Gamepad_RightX);
    Commands[2] = Axis(EKeys::Up, EKeys::Down, EKeys::Gamepad_RightY);
    PectoralDemand = Axis(EKeys::C, EKeys::Z, EKeys::Gamepad_RightY);
    Commands[3] = Axis(EKeys::D, EKeys::A, EKeys::Gamepad_LeftX);
}

FVector ASwimmer::Current() const
{
    const FVector P = GetActorLocation();
    return FlowBias + FVector(4.0 * FMath::Sin(P.Z / 300.), 5.0 * FMath::Cos(P.X / 500.), 0.);
}

void ASwimmer::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (!External) ReadControls();
    const float Response = 1.f - FMath::Exp(-DeltaSeconds / 0.09f);
    for (int32 I = 0; I < 4; ++I)
    {
        Commands[I] = FMath::IsFinite(Commands[I]) ? FMath::Clamp(Commands[I], -1.f, 1.f) : 0.f;
        Motors[I] += Response * (Commands[I] - Motors[I]);
    }

    Pectoral += Response * (PectoralDemand - Pectoral);
    const FQuat Q = GetActorQuat();
    const FVector V = Q.UnrotateVector(Hull->GetPhysicsLinearVelocity() - Current());
    const FVector Drag = V * (FVector(0.55, 3., 3.) + V.GetAbs() * FVector(0.007, 0.018, 0.018)) * DragScale;
    // Forces in kg cm/s^2. Neutral buoyancy counteracts world gravity.
    const FVector Lift(0, 0, -GetWorld()->GetGravityZ() * Hull->GetMass());
    Hull->AddForce(Q.RotateVector(FVector(210. * DriveScale * Motors[0], 155. * DriveScale * Pectoral, 0) - Drag) + Lift);
    const FVector Omega = Q.UnrotateVector(Hull->GetPhysicsAngularVelocityInRadians());
    // UE positive roll and pitch rotate about negative local X and Y.
    const FVector Torque(-120. * Motors[1], -650. * Motors[2], 820. * Motors[3]);
    Hull->AddTorqueInRadians(Q.RotateVector(Torque - FVector(58., 420., 440.) * Omega));

    const float Drive = FMath::Abs(Motors[0]);
    Phase = FMath::Fmod(Phase + DeltaSeconds * (4.f + Drive * 21.f), 2.f * PI);
    // Paired strokes are modeled by their cycle-averaged force at the hull center.
    for (int32 I=0; I<PectoralRoots.Num(); ++I)
    {
        const float Side = I ? 1.f : -1.f;
        const float Stroke = Pectoral * (16.f + Side * 12.f * FMath::Sin(Phase));
        PectoralRoots[I]->SetRelativeRotation(FRotator(0, Stroke, 0));
    }
    Tail->SetRelativeRotation(FRotator(0, (2.f + 22.f * Drive) * FMath::Sin(Phase) - 12.f * Motors[3], 0));
}

void ASwimmer::NotifyHit(UPrimitiveComponent* Mine, AActor* Other,
    UPrimitiveComponent* OtherComp, bool bSelfMoved, FVector HitLocation,
    FVector HitNormal, FVector NormalImpulse, const FHitResult& Hit)
{
    Super::NotifyHit(Mine, Other, OtherComp, bSelfMoved, HitLocation, HitNormal, NormalImpulse, Hit);
    const double Now = GetWorld()->GetTimeSeconds();
    // Record even the first contact inside the normal 200 ms impact debounce.
    if (Other && Other->ActorHasTag(TEXT("ColonyGoal")) && FParse::Param(FCommandLine::Get(),TEXT("MultiReef")))
        UE_LOG(LogTemp,Display,TEXT("MULTI_TOUCH %.6f"),50.*Other->GetActorScale3D().X);
    if (Other && Other->ActorHasTag(TEXT("RotatingMark")))
    {
        // Score the point of impact on the actual rotating surface including
        // contacts within the normal debounce. Never use the fish's center.
        const FVector Surface=Hit.ImpactPoint-Other->GetActorLocation();
        // Offline event alignment only. Keep the sensor and action packets unchanged.
        const FVector Center=Other->GetActorLocation(),Body=GetActorLocation();
        const FQuat Pose=GetActorQuat();
        UE_LOG(LogTemp,Display,TEXT("PATCH_POSE %.7f %.4f %.4f %.4f %.4f %.4f %.4f %.7f %.7f %.7f %.7f"),
            Now,Center.X,Center.Y,Center.Z,Body.X,Body.Y,Body.Z,Pose.X,Pose.Y,Pose.Z,Pose.W);
        const bool Ring=Other->ActorHasTag(TEXT("PaintedRing"));
        if(Other->ActorHasTag(TEXT("PaintedSolid")))
        {
            const FVector LocalPoint=Other->GetActorQuat().UnrotateVector(Surface);
            UE_LOG(LogTemp,Display,TEXT("PATCH_SOLID %.6f %.6f %.6f"),
                LocalPoint.X,LocalPoint.Y,LocalPoint.Z);
        }
        if(Other->ActorHasTag(TEXT("SpikySphere")))
        {
            // Keep centimeters, undo only rotation. The offline scorer
            // checks this point against the actual local mesh triangles.
            const FVector LocalPoint=Other->GetActorQuat().UnrotateVector(Surface);
            UE_LOG(LogTemp,Display,TEXT("PATCH_SPIKE %.6f %.6f %.6f"),
                LocalPoint.X,LocalPoint.Y,LocalPoint.Z);
        }
        const FVector Mark=SpinTarget::Mark(Other->GetActorQuat(),Ring);
        // Sector boundaries run along the tube, independent of its axial depth.
        const FVector Bearing=Ring ? FVector(0.,Surface.Y,Surface.Z) : Surface;
        const bool OnPatch=(Bearing.GetSafeNormal() | Mark)>=FMath::Cos(SpinTarget::HalfAngle);
        UE_LOG(LogTemp,Display,TEXT("PATCH_TOUCH %d %.6f %.6f %.6f %.7f %.7f %.7f"),
            int32(OnPatch),Surface.X,Surface.Y,Surface.Z,Mark.X,Mark.Y,Mark.Z);
    }
    if (Now - LastContact > 0.2)
    {
        ++Collisions;
        const bool Goal = Other && Other->ActorHasTag(TEXT("ColonyGoal"));
        UE_LOG(LogTemp,Display,TEXT("COLONY_IMPACT %u %s %s %s"),Collisions,
            Goal ? TEXT("goal") : TEXT("obstacle"),*GetNameSafe(Other),*GetNameSafe(OtherComp));
        if (OtherComp && (OtherComp->ComponentHasTag(TEXT("CoralBranch")) || OtherComp->ComponentHasTag(TEXT("CoralPlate"))))
            UE_LOG(LogTemp, Display, TEXT("COLONY_CONTACT %s"), *OtherComp->ComponentTags[0].ToString());
    }
    LastContact = Now;
}

void ASwimmer::RestartFish()
{
    SetActorLocationAndRotation(FVector(0,0,450), FRotator::ZeroRotator, false,
        nullptr, ETeleportType::TeleportPhysics);
    Hull->SetPhysicsLinearVelocity(FVector::ZeroVector);
    Hull->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
    Pectoral = PectoralDemand = 0.f;
    FMemory::Memzero(Motors);
    FMemory::Memzero(Commands);
    Collisions = 0;
    LastContact = -1.;
    Phase = 0.f;
}
