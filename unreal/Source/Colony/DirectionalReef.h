#pragma once
#include "CoreMinimal.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

// Centimetres in the initial body frame, +Y right, +Z up.
struct FDirectionalReef
{
    int32 Direction, Count, Open;
    double X, Offset, Half, Jitter;

    explicit FDirectionalReef(int32 Seed)
    {
        Count = FParse::Param(FCommandLine::Get(),TEXT("EightRoutes")) ? 8 : 4;
        Direction = Seed & (Count-1);
        FRandomStream R(Seed ^ 0x63A711);
        X = R.FRandRange(335,385);
        Offset = R.FRandRange(125,145);
        Half = R.FRandRange(58,72);
        Jitter = R.FRandRange(-14,14);
        Open = 1<<Direction;
        if(FParse::Param(FCommandLine::Get(),TEXT("MultiReef")))
        {
            X = R.FRandRange(275,475);
            Half = R.FRandRange(57,68);
            // Keep at least one solid rib between any pair of openings.
            const int32 Family = Direction & 4;
            Open |= 1<<(Family + ((Direction+R.RandRange(1,3))&3));
            if(R.FRand()<.5f)
            {
                for(int32 I=0;I<4;++I)
                {
                    const int32 Bit=1<<(Family+((Direction+I)&3));
                    if(!(Open&Bit)) { Open |= Bit; break; }
                }
            }
        }
    }

    FVector Center(int32 Index) const
    {
        switch(Index)
        {
        case 0: return FVector(X,Jitter,450+Offset);
        case 1: return FVector(X,Jitter,450-Offset);
        case 2: return FVector(X,-Offset,450+Jitter);
        case 3: return FVector(X,Offset,450+Jitter);
        default:
            // Both axial offsets exceed the aperture half-width, so a pure
            // climb or a pure turn cannot reach a diagonal opening.
            return FVector(X,(Index&1 ? 1. : -1.)*(Offset*.82+Jitter*.3),
                           450+(Index<6 ? 1. : -1.)*(Offset*.82-Jitter*.3));
        }
    }
};
