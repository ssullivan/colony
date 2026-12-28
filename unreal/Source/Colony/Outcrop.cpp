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
