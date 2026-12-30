#pragma once
#include "CoreMinimal.h"

// A dark polar cap on a sphere. Align its boundary exactly with a mesh ring.
namespace SpinTarget
{
    constexpr int32 Code=194, RingCode=195, SpikyCode=196;
    constexpr int32 CubeCode=197, OctahedronCode=198, CylinderCode=199;
    inline bool IsSolid(int32 Shape) { return Shape>=CubeCode && Shape<=CylinderCode; }
    constexpr int32 Oblique=4, Moving=5, Ring=7;
    constexpr int32 Varied=9;
    constexpr int32 Diagonal=13;
    inline bool IsRing(int32 Variant) { return Variant==Ring || Variant==Ring+1 || Variant==Varied+2 || Variant==Varied+3; }
    inline FVector Mark(const FQuat& Orientation,bool IsTorus)
    {
        return Orientation.RotateVector(IsTorus ? FVector::RightVector : -FVector::ForwardVector);
    }
    inline FVector Center(int32 Key,int32 Variant,double Age)
    {
        FVector C(700.,(Key&8) ? -80. : 80.,(Key&16) ? 395. : 505.);
        if(Variant>=Moving)
        {
            const double Excursion=Variant<Varied ? 65. : 45.+10.*((Key>>8)&3);
            const double Period=Variant<Varied ? 6.4 : 5.2+.8*((Key>>14)&3);
            const double Move=Excursion*FMath::Sin(2.*PI*(Age/Period+double((Key>>10)&15)/16.));
            if(Variant==Diagonal)
            {
                C.Y+=Move/FMath::Sqrt(2.);
                C.Z+=((Key&4) ? -Move : Move)/FMath::Sqrt(2.);
            }
            else if((Variant-Moving)%2) C.Z+=Move;
            else C.Y+=Move;
        }
        return C;
    }
    constexpr int32 Rings=56;
    constexpr int32 Cap=8;
    constexpr double HalfAngle=PI*Cap/Rings;

    // Private worker override. The three high bytes are periods and
    // switch time in tenths of a second. Accumulate turns across the switch.
    inline double Turns(double Age,double Period,uint32 Schedule)
    {
        if (!Schedule) return Age/Period;
        const double Before=(Schedule&255)*.1, After=((Schedule>>8)&255)*.1;
        const double At=((Schedule>>16)&255)*.1;
        if (Before<=0 || After<=0) return Age/Period;
        return FMath::Min(Age,At)/Before+FMath::Max(0.,Age-At)/After;
    }
    inline FQuat Rotation(int32 Key,int32 Variant,double Age,uint32 Schedule=0)
    {
        if(Variant>=Oblique)
        {
            // The oblique axis lies in YZ so the polar cap follows a great circle.
            // The torus spins about X, moving the painted sector around its hole.
            const double Tilt=(15.+double((Key>>6)%61))*PI/180.*((Key&1) ? -1. : 1.);
            const FVector Axis=IsRing(Variant) ? FVector::ForwardVector :
                FVector(0.,FMath::Sin(Tilt),FMath::Cos(Tilt));
            const double Speed=(Key&2) ? -1. : 1.;
            const double Cycle=Variant>=Varied ? 4.8+.8*(((Key>>2)&1)+2*((Key>>5)&1)) :
                Variant==Oblique && (Key&4) ? 3. : 6.;
            return FQuat(Axis,2.*PI*(double((Key>>16)%32)/32.+Speed*Turns(Age,Cycle,Schedule)));
        }
        const double Sign=(Variant&1) ? -1. : 1.;
        const double Period=Variant<2 ? 6. : 3.;
        const double Phase=2.*PI*(double((Key>>16)%32)/32.+Sign*Turns(Age,Period,Schedule));
        return FQuat(Variant<2 ? FVector::UpVector : FVector::RightVector,Phase);
    }
}
