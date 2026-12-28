#include "LabMode.h"
#include "Engine/Engine.h"
#include "Engine/Texture2D.h"
#include "Windows/WindowsHWrapper.h"

void ALabMode::OpenBrain()
{
    static_assert(sizeof(Brain)==14356);
    BrainMapping=CreateFileMappingW(INVALID_HANDLE_VALUE,nullptr,PAGE_READWRITE,0,
        sizeof(Brain),L"Local\\ColonyBrain1");
    if(!BrainMapping) return;
    BrainBus=(uint8*)MapViewOfFile(BrainMapping,FILE_MAP_READ,0,0,sizeof(Brain));
    if(!BrainBus) return;
    Cortex=UTexture2D::CreateTransient(192,64,PF_B8G8R8A8);
    Cortex->Filter=TF_Nearest;
    Cortex->SRGB=true;
    Cortex->UpdateResource();
}

void ALabMode::CloseBrain()
{
    if(BrainBus) UnmapViewOfFile(BrainBus);
    if(BrainMapping) CloseHandle(BrainMapping);
}

void ALabMode::ReceiveBrain(bool ResetPacket)
{
    if(ResetPacket)
    {
        Brain.Pair=0;
        HistoryCount=0;
        Head=0;
        return;
    }
    // The trainer publishes before sending its action and waits for the next
    // observation before it can overwrite the packet. Reject stale pairs.
    if(!BrainBus || Stats.Stage!=1 || FMemory::Memcmp(BrainBus,"BRN1",4)) return;
    uint32 Pair;
    FMemory::Memcpy(&Pair,BrainBus+4,4);
    if(Pair!=Frame || Pair==Brain.Pair) return;
    FMemory::Memcpy(&Brain,BrainBus,sizeof(Brain));
    FMemory::Memcpy(Trace[Head],Brain.Units[2],sizeof(Trace[Head]));
    Head=(Head+1)%TraceLength;
    HistoryCount=FMath::Min(HistoryCount+1,int32(TraceLength));
    auto* Image=(FColor*)FMemory::Malloc(192*64*sizeof(FColor));
    for(int i=0;i<3;i++)
    for(int y=0;y<64;y++)
    for(int x=0;x<64;x++)
    {
        const int V=Brain.Maps[i][y*64+x];
        Image[y*192+i*64+x]=FColor(5+V*V/265,18+V*230/255,32+V*204/255,255);
    }
    static FUpdateTextureRegion2D Region(0,0,0,0,192,64);
    Cortex->UpdateTextureRegions(0,1,&Region,192*4,4,(uint8*)Image,
        [](uint8* P,const FUpdateTextureRegion2D*){ FMemory::Free(P); });
}

void ALabHUD::DrawBrain(ALabMode* L,float S)
{
    const auto& B=L->Brain;
    const FLinearColor Mint(.15f,.96f,.76f), Frost(.60f,.79f,.87f), Amber(1.f,.38f,.12f);
    auto Text=[&](float X,float Y,const FString& Str,FLinearColor Color,float Scale=1.f){
        DrawText(Str,Color,X*S,Y*S,GEngine->GetSmallFont(),Scale*S);
    };
    auto Box=[&](float X,float Y,float W,float H,FLinearColor Color){
        DrawRect(Color,X*S,Y*S,W*S,H*S);
    };
    Box(16,58,278,606,{.003f,.012f,.025f,.95f});
    Text(30,70,TEXT("NEURAL ACTIVITY"),Mint,1.12f);
    Text(192,72,FString::Printf(TEXT("PAIR %06u"),B.Pair),Frost,.9f);
    Text(30,97,TEXT("VISUAL CORTEX   /   peak contrast"),Frost);
    for(int i=0;i<3;i++)
    {
        const float X=30+86*i;
        DrawTexture(L->Cortex,X*S,120*S,78*S,78*S,i/3.f,0,1.f/3,1);
        Text(X,203,FString::Printf(TEXT("L%d   ch %02u"),i+1,B.Channels[i]+1),Mint,.92f);
    }
    Box(30,229,250,1,Frost.CopyWithNewOpacity(.25f));
    Text(30,240,TEXT("ACTIVATIONS"),Frost);
    Text(149,240,TEXT("- negative"),Amber,.93f);
    Text(214,240,TEXT("+ positive"),Mint,.93f);
    const TCHAR* Names[]={TEXT("Visual"),TEXT("Fusion"),TEXT("GRU"),TEXT("Decision")};
    const int Unit=L->SelectedUnit;
    for(int Layer=0;Layer<4;Layer++)
    {
        float X=30+130*(Layer%2), Y=267+96*(Layer/2);
        Text(X,Y,Names[Layer],FLinearColor::White);
        Text(X+66,Y,FString::Printf(TEXT("%+.3f"),B.Units[Layer][Unit]),Frost,.94f);
        for(int i=0;i<128;i++)
        {
            float V=B.Units[Layer][i];
            float Px=X+(i%16)*7.5f, Py=Y+21+(i/16)*7.5f;
            if(i==Unit) Box(Px-1,Py-1,8,8,FLinearColor::White);
            const float Strength=FMath::Sqrt(FMath::Clamp(FMath::Abs(V),0.f,1.f));
            Box(Px,Py,6,6,FMath::Lerp(FLinearColor(.012f,.032f,.052f),V>=0?Mint:Amber,Strength));
        }
    }
    Text(30,458,FString::Printf(TEXT("GRU   /   UNIT %03d"),Unit+1),Mint,1.05f);
    const auto At=[&](int Age,int I){
        return Age<L->HistoryCount ? L->Trace[(L->Head+L->TraceLength-1-Age)%L->TraceLength][I] : 0.f;
    };
    Text(176,459,FString::Printf(TEXT("change %+.3f"),At(0,Unit)-At(1,Unit)),Frost,.94f);
    Box(30,485,250,75,{.009f,.026f,.044f});
    Box(30,522,250,1,Frost.CopyWithNewOpacity(.29f));
    for(int i=1;i<L->HistoryCount;i++)
    {
        float X=279.f-(249.f*i/(L->TraceLength-1));
        DrawLine(X*S,(522-36*At(i,Unit))*S,(X+249.f/(L->TraceLength-1))*S,
            (522-36*At(i-1,Unit))*S,Mint,1.6f*S);
    }
    Text(30,565,TEXT("5 s history     -1 to +1"),Frost,.93f);
    Text(210,565,TEXT("J / K  unit"),Mint,.93f);
    Box(30,590,250,1,Frost.CopyWithNewOpacity(.25f));
    Text(30,600,FString::Printf(TEXT("Attempt %u     PPO updates %u"),L->Stats.Attempt,L->Stats.Updates),FLinearColor::White);
    Text(30,626,FString::Printf(TEXT("Arrivals %u / %u     Reward %+.2f"),L->Stats.Wins,L->Stats.Completed,L->Stats.Reward),Frost);
}
