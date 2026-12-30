#include "CoreMinimal.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
// Rings run counterclockwise around each growth axis. Share vertices across
// the seam so the illumination remains continuous even on thin branches.
struct FReefSurface
{
    TArray<FVector> Points, Normals;
    TArray<int32> Faces;

    template<class F>
    void Sweep(int32 Sides, int32 Steps, F Position, bool Flip=false)
    {
        int32 First=Points.Num();
        for(int32 J=0; J<=Steps; ++J)
        for(int32 I=0; I<Sides; ++I)
        {
            const double A=2*UE_DOUBLE_PI*I/Sides;
            Points.Add(Position(A,double(J)/Steps));
        }
        for(int32 J=0; J<=Steps; ++J)
        for(int32 I=0; I<Sides; ++I)
        {
            const int32 Row=First+J*Sides, P=Row+I, Q=Row+(I+1)%Sides;
            const FVector Tangent=Points[Q]-Points[Row+(I+Sides-1)%Sides];
            const FVector Axis=Points[J<Steps?P+Sides:P]-Points[J?P-Sides:P];
            Normals.Add((Tangent ^ Axis).GetSafeNormal()*(Flip?-1.:1.));
            if(J==Steps) continue;
            if(Flip) Faces.Append({P,Q,P+Sides,Q,Q+Sides,P+Sides});
            else Faces.Append({P,P+Sides,Q,Q,P+Sides,Q+Sides});
        }
    }

    void Boulder(FVector Center,FVector Radius,int N,FVector Offset,FRotator Rotation)
    {
        const int32 Bottom=Points.Num();
        const int32 Top=Bottom+N*(N/2);
        Sweep(N,N/2,[&](double A,double T){
            const double Z=T*1.998-.999;
            const double R=FMath::Pow(1.-FMath::Pow(FMath::Abs(Z),3.4),.32);
            FVector V=Radius*FVector(R*FMath::Cos(A),R*FMath::Sin(A),Z);
            const FVector P=Center+V+Offset;
            const double D=.28*FMath::PerlinNoise3D(P/87.)+.12*FMath::PerlinNoise3D(P/33.)
                          +.047*FMath::PerlinNoise3D(P/12.);
            return Center+Rotation.RotateVector(V*(1.+D));
        });
        for(int32 I=1; I<N-1; ++I)
        {
            Faces.Append({Bottom,Bottom+I,Bottom+I+1,Top,Top+I+1,Top+I});
        }
    }

    void Twig(FVector A, FVector B, double R, double Tip)
    {
        FVector X,Y;
        const FVector D=B-A;
        D.GetSafeNormal().FindBestAxisVectors(X,Y);
        Sweep(6,2,[&](double Angle,double T){
            return A+D*T+(X*FMath::Cos(Angle)+Y*FMath::Sin(Angle))*FMath::Lerp(R,Tip,T);
        }, ((X^Y)|D)<0.);
    }

    void Emit(UProceduralMeshComponent* Mesh, UMaterialInterface* Material)
    {
        if(!Points.Num()) return;
        const int32 Section=Mesh->GetNumSections();
        Mesh->CreateMeshSection(Section,Points,Faces,Normals,{}, {}, {},true);
        Mesh->SetMaterial(Section,Material);
    }
};
}

void BuildArchFace(AActor* Reef, const TArray<FTransform>& Blocks, UMaterialInterface* Rock)
{
    auto* Mesh=NewObject<UProceduralMeshComponent>(Reef);
    Mesh->SetupAttachment(Reef->GetRootComponent());
    Mesh->SetCollisionProfileName(TEXT("BlockAll"));
    Mesh->SetCanEverAffectNavigation(false);
    Mesh->RegisterComponent();
    FReefSurface Face;
    for(const auto& Block:Blocks)
        Face.Boulder(Block.GetLocation(),Block.GetScale3D()*.5,36,FVector::ZeroVector,Block.Rotator());
    Face.Emit(Mesh,Rock);
}

void GrowOutcrop(AActor* Reef, FVector Peak, double Bed, int32 Index,
                  int32 Seed, UMaterialInterface* Rock, UMaterialInterface* Base)
{
    FRandomStream Stream(Seed);
    auto Rand=[&](double A,double B){return A+(B-A)*Stream.FRand();};
    auto* Mesh=NewObject<UProceduralMeshComponent>(Reef);
    Mesh->SetupAttachment(Reef->GetRootComponent());
    Mesh->SetRelativeLocation(Peak);
    Mesh->SetCollisionProfileName(TEXT("BlockAll"));
    Mesh->SetCanEverAffectNavigation(false);
    Mesh->RegisterComponent();
    auto Color=[&](FLinearColor C){
        auto* M=UMaterialInstanceDynamic::Create(Base,Mesh);
        M->SetVectorParameterValue(TEXT("Color"),C);
        return M;
    };
    FReefSurface Stone, Shelf, Rim, Under, Fan, Tips, Branch, Gold;
    const double H=Peak.Z-Bed;
    const double Side=Peak.Y<0 ? 1. : -1.;
    const FVector Offset(Rand(1,30),Rand(1,30),Rand(1,30));
    // Irregular crags share one world-space noise field across the colony.
    auto Crag=[&](FVector Center,FVector Radius,int N){
        Stone.Boulder(Center,Radius,N,Offset,FRotator::ZeroRotator);
    };
    Crag({0,0,-H*.56},{118,108,H*.57},64);
    for(int J=0;J<7;++J)
    {
        const double A=J*2.4, Height=H*Rand(.28,.82);
        Crag({88*FMath::Cos(A),76*FMath::Sin(A),-H+Height*.42},
             {Rand(46,89),Rand(44,72),Height*.63},28);
    }

    // A smaller central outcrop supports either a shelf or a branching obstacle.
    const bool InLane=Index<0; // -1 plate, -2 staghorn, nonnegative for background colonies
    const bool HasPlate=Index==-1;
    // Radial ridges, fluted margins and a curled lip around each shallow cup.
    for(int J=0;J<7;++J)
    {
        const double A=J*2.39+Index, Phase=Rand(0,6);
        const bool Cap=HasPlate && J==0;
        const double Radius=Cap ? 81. : Rand(49,88);
        const FVector Root=Cap ? FVector(0,0,65) : FVector(78*FMath::Cos(A),Side*(J?90:12),-H*(.12+.094*J));
        const FRotator Tilt=Cap ? FRotator(5,0,4) : FRotator(Rand(-18,18),Rand(-30,30),Side*Rand(6,20));
        auto Plate=[&](double U,double T,double Thickness){
            const double Lobe=.095*FMath::Sin(5*U+Phase)+.045*FMath::Cos(12*U)+.019*FMath::Sin(29*U);
            const double R=Radius*T*(1+T*Lobe);
            const double Z=Radius*(.34*FMath::Sqrt(T)+T*T*(.085*FMath::Sin(4*U+Phase)
                +.025*FMath::Cos(13*U)+.012*FMath::Sin(34*U)))-Thickness;
            return Root+Tilt.RotateVector(FVector(R*FMath::Cos(U),R*FMath::Sin(U)*.84,Z));
        };
        Shelf.Sweep(144,8,[&](double U,double T){return Plate(U,.01+.945*T,0);},true);
        Rim.Sweep(144,2,[&](double U,double T){return Plate(U,.955+.045*T,0);},true);
        Rim.Sweep(144,1,[&](double U,double T){return Plate(U,1,2.2*(1-T));});
        Under.Sweep(144,5,[&](double U,double T){return Plate(U,.01+.99*T,2.2+13*(1-T)*(1-T));});
    }

    // Sea fans bifurcate in a plane, while staghorn branches spread in 3D.
    auto Grow=[&](auto&& Self,FVector Start,double Az,double Lean,double L,double W,int Depth,bool Flat,bool Yellow)->void {
        FVector Dir(FMath::Cos(Az)*FMath::Sin(Lean),FMath::Sin(Az)*FMath::Sin(Lean),FMath::Cos(Lean));
        FVector End=Start+Dir*L;
        auto& Stem=Yellow?Gold:(Flat?Fan:Branch);
        Stem.Twig(Start-Dir*W*.5,End+Dir*W*.3,W,W*.76);
        if(Depth==0)
        {
            Tips.Twig(End,End+Dir*W*2.1,W*.77,.08);
            return;
        }
        for(int Sign : {-1,1})
        {
            double Turn=Flat?Rand(-.13,.13):Sign*Rand(.45,1.12);
            Self(Self,End,Az+Turn,Lean*.84+Sign*Rand(.24,.62),L*Rand(.66,.89),W*.72,Depth-1,Flat,Yellow);
        }
    };
    if(InLane)
    {
        if(Index==-3)
        {
            // A thick, continuous coral trunk for the isolated crossing bench.
            Branch.Boulder({0,0,67},{29,39,91},48,Offset,FRotator::ZeroRotator);
            for(int Sign : {-1,1})
                Grow(Grow,{0,Sign*16.,117},1.57,Sign*.52,48,11,3,false,false);
        }
        else if(HasPlate)
            Under.Twig({0,0,-28},{0,0,65},23,12);
        else
            Grow(Grow,{0,0,-29},1.57,0.,119.,16.,3,false,false);
    }
    for(int J=0;!HasPlate && J<4;++J)
    {
        bool Flat=J!=1;
        FVector Root(Rand(-54,54),Side*Rand(0,48),-29);
        Grow(Grow,Root,Flat?Rand(.94,1.95):Rand(0,6),Rand(-.42,.42),
             Flat?Rand(28,47):40,Flat?4.:10.,Flat?6:5,Flat,J==3);
    }
    Stone.Emit(Mesh,Rock);
    // Use the visible triangles so the gaps between branches remain open.
    auto CoralMesh=[&](FName Tag){
        auto* Part=NewObject<UProceduralMeshComponent>(Reef);
        Part->SetupAttachment(Mesh);
        Part->ComponentTags.Add(Tag);
        Part->bUseComplexAsSimpleCollision=true;
        Part->SetCollisionProfileName(TEXT("BlockAll"));
        Part->SetCanEverAffectNavigation(false);
        Part->RegisterComponent();
        return Part;
    };
    auto* Plates=CoralMesh(TEXT("CoralPlate"));
    auto* Stems=CoralMesh(TEXT("CoralBranch"));
    Shelf.Emit(Plates,Color(Index%2?FLinearColor(.94f,.27f,.16f):FLinearColor(.73f,.21f,.32f)));
    Rim.Emit(Plates,Color({1.6f,1.04f,.72f}));
    Under.Emit(Plates,Color({.51f,.17f,.12f}));
    Fan.Emit(Stems,Color({.33f,.66f,1.55f}));
    Branch.Emit(Stems,Color({.14f,.53f,.36f}));
    Tips.Emit(Stems,Color({1.47f,1.24f,1.42f}));
    Gold.Emit(Stems,Color({1.55f,.75f,.09f}));
}

// Standalone monochrome object benchmark. Dimensions are centimetres.
void RecognitionSpecimen(AActor* Actor,int32 Kind,int32 Identity,float Brightness)
{
    auto* Mesh=Cast<UProceduralMeshComponent>(Actor->GetRootComponent());
    if(!Mesh)
    {
        Mesh=NewObject<UProceduralMeshComponent>(Actor);
        Actor->SetRootComponent(Mesh);
        Mesh->SetMobility(EComponentMobility::Movable);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->RegisterComponent();
    }
    Mesh->ClearAllMeshSections();
    FRandomStream R(713723+Identity*104729+Kind*911);
    auto U=[&](float L,float H){return double(R.FRandRange(L,H));};
    FReefSurface S;
    const FVector Offset=R.VRand()*780.;
    if(Kind==0 || Kind==2)
    {
        // Bushy three-dimensional branches and a planar, linked sea fan.
        const bool Fan=Kind==2;
        const int Arms=Fan?R.RandRange(10,14):R.RandRange(5,9);
        const double Breadth=U(35,57);
        TArray<FVector> Previous;
        for(int I=0;I<Arms;++I)
        {
            FVector P(0,0,-43);
            const double T=2.*I/(Arms-1)-1.;
            const double Angle=I*2.4+U(-.25,.25);
            const double Height=U(70,98)-(Fan?23*FMath::Abs(T):0.);
            const FVector D=Fan?FVector(U(-6,6),Breadth*T,Height):
                FVector(Breadth*FMath::Cos(Angle),Breadth*FMath::Sin(Angle),Height);
            for(int J=0;J<7;++J)
            {
                const double F=(J+1.)/7;
                FVector B=FVector(0,0,-43)+D*F+R.VRand()*(Fan?2.:5.);
                const double W=(Fan?2.6:6.3)*(1.-.7*F);
                S.Twig(P,B,W+.4,W);
                if(Fan)
                {
                    if(I && J>0 && R.FRand()<.79f) S.Twig(Previous[J],B,1.1,.95);
                    if(!I) Previous.Add(B); else Previous[J]=B;
                }
                else if(J>=2)
                {
                    FVector V=R.VRand();
                    V.Z=FMath::Abs(V.Z)+.25;
                    FVector Tip=B+V*U(10,24);
                    S.Twig(B,Tip,W*.8,1.65);
                    S.Twig(Tip,Tip+FVector(U(-7,7),U(-7,7),U(4,10)),1.7,.7);
                }
                P=B;
            }
        }
    }
    else if(Kind==1)
    {
        S.Twig({0,0,-44},{0,0,35},8,3);
        const int Layers=R.RandRange(3,6);
        for(int I=0;I<Layers;++I)
        {
            const FVector C(U(-14,14),U(-14,14),-34.+64.*I/(Layers-1));
            const double Size=U(29,51),Phase=U(0,6),Tilt=U(-.27f,.27f);
            auto Shelf=[&](double A,double T,double Base){
                double D=T*Size*(1.+.09*FMath::Sin(5*A+Phase)+.045*FMath::Sin(17*A));
                return C+FVector(D*FMath::Cos(A),D*FMath::Sin(A),
                    Base+9*T*T+D*Tilt*FMath::Cos(A)+2*T*FMath::Sin(6*A+Phase));
            };
            S.Sweep(72,6,[&](double A,double T){return Shelf(A,T,0);},true);
            S.Sweep(72,6,[&](double A,double T){return Shelf(A,T,-3);});
            S.Sweep(72,1,[&](double A,double T){return Shelf(A,1,-3*T);},true);
            S.Twig({0,0,C.Z-7},C,5,6);
        }
    }
    else if(Kind==3)
    {
        S.Boulder({0,0,0},{U(34,53),U(38,58),U(28,48)},40,Offset,FRotator(U(-20,20),U(-40,40),0));
        for(int I=0;I<5;++I)
            S.Boulder(R.VRand()*32.,{U(14,28),U(14,28),U(14,28)},24,Offset,FRotator::ZeroRotator);
    }
    else if(Kind==4)
    {
        const double Span=U(32,48),H=U(48,74);
        for(int I=0;I<=10;++I)
        {
            const double A=I*UE_DOUBLE_PI/10;
            FVector C(U(-6,6),Span*FMath::Cos(A),-37+H*FMath::Sin(A));
            S.Boulder(C,{U(14,27),U(12,20),U(15,22)},24,Offset,FRotator(0,0,U(-18,18)));
        }
    }
    else if(Kind==5)
    {
        // Unfamiliar tube cluster for open-set evaluation.
        for(int I=0;I<6;++I)
        {
            const FVector C(U(-30,30),U(-30,30),-36);
            const double H=U(35,89),W=U(7,14);
            S.Sweep(24,6,[&](double A,double T){
                return C+FVector(W*FMath::Cos(A)+T*T*8,W*FMath::Sin(A),H*T);
            });
        }
    }
    else if(Kind==6) // Vent chimneys with mineral collars
    {
        for(int I=0;I<4;++I)
        {
            FVector P(U(-25,25),U(-24,24),-40);
            const double H=I?U(37,78):90., W=U(9,19);
            for(int J=0;J<6;++J)
            {
                const FVector Q=P+FVector(U(-4,4),U(-4,4),H/6);
                const double D=W*(1.-J*.12);
                S.Twig(P,Q,D*1.18,D*.85);
                P=Q;
            }
        }
    }
    else if(Kind==7) // Curved kelp blades
    {
        const int Count=R.RandRange(7,15);
        for(int I=0;I<Count;++I)
        {
            const double H=U(54,92), Phase=U(0,6), W=U(2,6);
            const FVector D(U(-36,36),U(-38,38),H);
            S.Sweep(10,18,[&](double A,double T){
                const double V=W*FMath::Sin(.08+T*3.);
                return FVector(0,0,-42)+T*D+FVector(9*FMath::Sin(Phase+4*T)+V*FMath::Cos(A),
                    6*FMath::Cos(Phase+6*T)+V*.23*FMath::Sin(A),0);
            });
        }
    }
    else if(Kind==8) // Submerged tire
    {
        const double Radius=U(29,39), Width=U(8,14);
        S.Sweep(54,24,[&](double A,double T){
            const double B=2*UE_DOUBLE_PI*T;
            const double D=Radius+Width*FMath::Cos(B)+.9*FMath::Sin(24*A);
            return FVector(Width*1.3*FMath::Sin(B),D*FMath::Cos(A),D*FMath::Sin(A));
        });
    }
    else if(Kind==9) // Snapped trunk with sparse broken limbs
    {
        const FVector BasePoint(0,0,-44), Axis(U(-18,18),U(-20,20),91);
        S.Twig(BasePoint,BasePoint+Axis,12,5);
        for(int I=0;I<8;++I)
        {
            const FVector P=BasePoint+Axis*U(.12f,.85f);
            const FVector Q=P+FVector(U(-36,36),U(-38,38),U(4,26));
            S.Twig(P,Q,5,2);
            S.Twig(Q,Q+FVector(U(-12,12),U(-10,10),U(6,17)),2,1);
        }
    }
    auto* Base=LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    auto* Mat=UMaterialInstanceDynamic::Create(Base,Mesh);
    Mat->SetVectorParameterValue(TEXT("Color"),FLinearColor(Brightness,Brightness,Brightness));
    if(S.Points.Num())
    {
        Mesh->CreateMeshSection(0,S.Points,S.Faces,S.Normals,{}, {}, {},false);
        Mesh->SetMaterial(0,Mat);
    }
}

// Deterministic optical bench, independent of training reef construction.
void BuildEyeChart(UWorld* World)
{
    AActor* Owner=World->SpawnActor<AActor>();
    auto* Mesh=NewObject<UProceduralMeshComponent>(Owner);
    Owner->SetRootComponent(Mesh);
    Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Mesh->SetCastShadow(false);
    Mesh->RegisterComponent();
    auto* Base=LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    for(int Layer=0;Layer<2;++Layer)
    {
        FReefSurface S;
        auto Quad=[&](double X,double Y,double Z,double W,double H){
            int I=S.Points.Num();
            for(FVector P : {FVector(X,Y,Z),FVector(X,Y+W,Z),FVector(X,Y+W,Z+H),FVector(X,Y,Z+H)})
            {
                S.Points.Add(P+FVector(12,0,452));
                S.Normals.Add(FVector(-1,0,0));
            }
            S.Faces.Append({I,I+1,I+2,I,I+2,I+3});
        };
        if(!Layer) Quad(200,-240,-240,480,480);
        else
        {
            for(int J=-22;J<22;++J)
                for(int K=-22;K<22;++K)
                    if(((J+K)&1) && (FMath::Abs(J)>8 || FMath::Abs(K)>8)
                        && !(FMath::Abs(J+.5)>12 && FMath::Abs(J+.5)<18 && K>=-5 && K<0))
                        Quad(199.8,10*J,10*K,10,10);
            for(int B=0;B<4;++B)
            {
                double W=.5+.25*B;
                for(double Y=-45;Y<45;Y+=2*W) Quad(199.8,Y,-20+B*10,W,9);
            }
            for(int I=0;I<96;I+=2)
            {
                const int J=S.Points.Num();
                S.Points.Add(FVector(211.8,0,503));
                for(int K=0;K<2;++K)
                {
                    double A=2*UE_DOUBLE_PI*(I+K)/96;
                    S.Points.Add(FVector(211.8,25*FMath::Cos(A),503+25*FMath::Sin(A)));
                }
                S.Faces.Append({J,J+1,J+2});
                for(int K=0;K<3;++K) S.Normals.Add(FVector(-1,0,0));
            }
            // Three contrast probes against an otherwise dark field.
            Quad(140,-48,-41,3,3);
            Quad(140,44,-41,3,3);
            Quad(140,38,24,6,6);
            Quad(140,-108,-20,4,4);
            Quad(140,104,-20,4,4);
        }
        Mesh->CreateMeshSection(Layer,S.Points,S.Faces,S.Normals,{}, {}, {},false);
        auto* Paint=UMaterialInstanceDynamic::Create(Base,Mesh);
        const float G=Layer?1.7f:.008f;
        Paint->SetVectorParameterValue(TEXT("Color"),FLinearColor(G,G,G));
        Mesh->SetMaterial(Layer,Paint);
    }
}

// Fixed physical test geometry. Destroyed with the seed's other reef actors.
void BuildVisionChallenge(UWorld* World,int32 Seed)
{
    if(Seed%3==0) return;
    auto* Owner=World->SpawnActor<AActor>();
    Owner->Tags.Add(TEXT("ColonyReef"));
    auto* Part=NewObject<UProceduralMeshComponent>(Owner);
    Owner->SetRootComponent(Part);
    Part->ComponentTags.Add(TEXT("CoralBranch"));
    Part->bUseComplexAsSimpleCollision=true;
    Part->SetCollisionProfileName(TEXT("BlockAll"));
    Part->RegisterComponent();
    FReefSurface S;
    if(Seed%3==1)
    {
        // Two tall coral fingers. Gap is 80 cm at the constriction.
        const double Center=(Seed&1) ? 22. : -22.;
        for(int Side : {-1,1})
        {
            const FVector P(500,Center+Side*62.,360);
            S.Twig(P,P+FVector(0,0,660),22,22);
            for(int I=0;I<8;++I)
            {
                const FVector B=P+FVector(0,0,65+76*I);
                S.Twig(B,B+FVector(19*(I%3-1),Side*74,55),16,7);
            }
        }
    }
    else
    {
        // A thin fan sweeps across the moving disk's line of sight.
        const double Side=(Seed&1) ? -1. : 1.;
        const FVector B(357,Side*82,453);
        S.Twig(B-FVector(0,0,370),B+FVector(0,0,102),9,5);
        for(int I=-2;I<=2;++I)
            S.Twig(B+FVector(0,0,-54+I*14),B+FVector(I*3,-Side*(40+I*8),15+I*20),5,2);
    }
    auto* Base=LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    auto* Paint=UMaterialInstanceDynamic::Create(Base,Part);
    Paint->SetVectorParameterValue(TEXT("Color"),FLinearColor(.53f,.19f,.22f));
    S.Emit(Part,Paint);
}

// Movable foreground fork for the isolated paired camera bench.
AActor* CreatePairBranch(UWorld* World)
{
    auto* Owner=World->SpawnActor<AActor>();
    auto* Part=NewObject<UProceduralMeshComponent>(Owner);
    Owner->SetRootComponent(Part);
    Part->SetMobility(EComponentMobility::Movable);
    Part->bUseComplexAsSimpleCollision=true;
    Part->SetCollisionProfileName(TEXT("BlockAll"));
    Part->RegisterComponent();
    FReefSurface S;
    S.Twig(FVector(0,0,-6),FVector(0,0,4),.50,.26);
    S.Twig(FVector(0,0,-1.5),FVector(.2,1.9,2.4),.22,.09);
    S.Twig(FVector(0,0,1.3),FVector(-.1,-1.4,3.4),.16,.08);
    auto* Base=LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    auto* Paint=UMaterialInstanceDynamic::Create(Base,Part);
    Paint->SetVectorParameterValue(TEXT("Color"),FLinearColor(.38f,.17f,.21f));
    S.Emit(Part,Paint);
    return Owner;
}
