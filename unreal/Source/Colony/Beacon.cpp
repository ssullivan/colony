#include "Engine/StaticMeshActor.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"

namespace
{
// Local X points into the scene. The radial profile is in the plane facing the swimmer.
FVector BeaconSurface(int32 Form,double U,double V)
{
    const double A=2.*PI*V, C=FMath::Cos(A), S=FMath::Sin(A);
    double X=-FMath::Cos(PI*U), R=FMath::Sin(PI*U);
    double Y=1., Z=1.;
    if(Form==15)
    {
        const double Ring=.69+.31*FMath::Cos(2.*PI*U);
        return FVector(.31*FMath::Sin(2.*PI*U),C*Ring,S*Ring);
    }
    switch(Form)
    {
        case 1: Y=.60; break;
        case 2: Z=.60; break;
        case 3: R*=.80-.19*S*R; break;
        case 4: R*=.81+.19*FMath::Cos(2*A); break;
        case 5: R*=.76+.24*FMath::Cos(3*A); break;
        case 6: R*=.75+.25*FMath::Cos(4*A); break;
        case 7: R*=.76+.24*FMath::Cos(5*A); break;
        case 8: R*=.82+.18*FMath::Cos(6*A); break;
        case 9: R*=.87+.13*FMath::Cos(8*A); break;
        case 10: R*=.72/FMath::Pow(FMath::Pow(FMath::Abs(C),8.)+FMath::Pow(FMath::Abs(S),8.),.125); break;
        case 11: R/=FMath::Abs(C)+FMath::Abs(S); break;
        case 12: R*=.82-.18*FMath::Cos(4*A); break;
        case 13: R*=.72+.28*FMath::Cos(5*A+2.5*R); break;
        case 14: R*=.75+.25*FMath::Cos(3*A+3.*R); break;
        default: return FVector(X,C*R,S*R);
    }
    return FVector(.62*X,Y*C*R,Z*S*R);
}

// Wide contrasting markings remain visible on the G8 sensors.
bool DarkPatch(int32 Pattern,FVector P)
{
    const double Y=P.Y,Z=P.Z,D=Y*Y+Z*Z;
    switch(Pattern)
    {
        case 0: return Y<0.;
        case 1: return Z<0.;
        case 2: return FMath::Abs(Y)<.27;
        case 3: return FMath::Abs(Z)<.27;
        case 4: return Y*Z>0.;
        case 5: return FMath::Abs(Y+Z)<.35;
        case 6: return D>.09 && D<.36;
        case 7: return FMath::Cos(8.*Y)*FMath::Cos(8.*Z)<0.;
        case 8: return FMath::Cos(12.*Y)>0.;
        case 9: return FMath::Cos(12.*Z)>0.;
        case 10: return FMath::Cos(9.*Z+2.*FMath::Sin(6.*Y))>0.;
        default: return FMath::Cos(9.*Y)+FMath::Cos(9.*Z)>0.6;
    }
}
}

void SetBeacon(AStaticMeshActor* Actor,int32 Code)
{
    auto* Base=Actor->GetStaticMeshComponent();
    auto* Part=Actor->FindComponentByClass<UProceduralMeshComponent>();
    Base->SetVisibility(Code==0,false);
    if(Part) Part->SetVisibility(Code!=0);
    if(!Code) return;
    if(!Part)
    {
        Part=NewObject<UProceduralMeshComponent>(Actor);
        Part->SetupAttachment(Base);
        Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Part->SetCanEverAffectNavigation(false);
        Part->RegisterComponent();
    }
    const int32 Form=(Code-1)/12, Pattern=(Code-1)%12;
    constexpr int32 N=56, M=112;
    TArray<FVector> Points,Normals;
    TArray<FVector2D> UV;
    TArray<int32> Faces[2];
    for(int32 I=0;I<=N;++I)
    for(int32 J=0;J<=M;++J)
    {
        const double U=double(I)/N,V=double(J)/M;
        const FVector P=BeaconSurface(Form,U,V);
        const FVector Du=BeaconSurface(Form,U+.001,V)-BeaconSurface(Form,U-.001,V);
        const FVector Dv=BeaconSurface(Form,U,V+.001)-BeaconSurface(Form,U,V-.001);
        FVector Normal=(Dv^Du).GetSafeNormal(1.e-20);
        if(Form==15) Normal=-Normal;
        if(Normal.IsNearlyZero()) Normal=P.GetSafeNormal();
        Normals.Add(Normal);
        UV.Add(FVector2D(U,V));
        const int32 A=Points.Add(P*50.),B=A+M+1;
        if(I<N && J<M)
        {
            const bool Dark=DarkPatch(Pattern,BeaconSurface(Form,(I+.5)/N,(J+.5)/M));
            Faces[Dark ? 1:0].Append({A,B,A+1,B,B+1,A+1,A,A+1,B,B,A+1,B+1});
        }
    }
    auto* Material=LoadObject<UMaterialInterface>(nullptr,TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    for(int32 K=0;K<2;++K)
    {
        Part->CreateMeshSection(K,Points,Faces[K],Normals,UV,TArray<FColor>(),TArray<FProcMeshTangent>(),false);
        auto* Paint=UMaterialInstanceDynamic::Create(Material,Actor);
        Paint->SetVectorParameterValue(TEXT("Color"),K ? FLinearColor(.035f,.008f,.06f) :
            (Form%2 ? FLinearColor(2.f,2.6f,.45f) : FLinearColor(.4f,2.f,3.f)));
        Part->SetMaterial(K,Paint);
    }
}
