#include "LabMode.h"
#include "Swimmer.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Texture2D.h"

void ALabHUD::DrawHUD()
{
    auto* L=GetWorld()->GetAuthGameMode<ALabMode>();
    if(!L||!L->Fish||L->Batch) return;
    float W=Canvas->SizeX,H=Canvas->SizeY;
    float S=FMath::Min(1.25f,FMath::Min(W/1040,H/720));
    FLinearColor Ink(.004f,.016f,.028f,.91f), Mint(.18f,.96f,.79f), Soft(.58f,.79f,.85f);
    auto Label=[&](float X,float Y,FString Text,FLinearColor Color,float Scale=1.f){
        DrawText(Text,Color,X,Y,GEngine->GetSmallFont(),S*Scale);
    };
    DrawRect(Ink,0,0,W,44*S);
    DrawRect(Mint,18*S,14*S,4*S,16*S);
    Label(32*S,11*S,TEXT("C O L O N Y    /    REEF LAB"),Mint,1.2f);
    Label(300*S,13*S,FString::Printf(TEXT("SEED  %d      /      PAIR  %06u      /      %s"),L->Seed,L->Frame,
        L->Frozen?TEXT("PAUSED"):L->Watching?(L->Stats.Stage==2?TEXT("FINISHED"):FPlatformTime::Seconds()-L->LastAction>5?TEXT("WAITING FOR TRAINER"):TEXT("LIVE TRAINING")):L->Waiting?TEXT("WAITING FOR ACTION"):L->Fish->External?TEXT("POLICY"):TEXT("MANUAL")),Soft);
    const bool Inspect=L->Watching && L->ShowBrain && L->Brain.Pair && L->Cortex;
    if(Inspect) DrawBrain(L,S);
    else if(L->School>=0)
    {
        const auto& M=L->Stats;
        const float X0=30*S;
        DrawRect(Ink,16*S,58*S,252*S,276*S);
        Label(X0,70*S,M.History[8] ? FString::Printf(TEXT("TARGET %03u    /    LIVE"),M.History[8]) : FString(TEXT("WORLD MODEL    /    LIVE")),Mint,1.12f);
        Label(X0,99*S,FString::Printf(TEXT("Fish %d of %u     Reef %u"),L->School+1,M.History[0],M.Attempt),Soft);
        Label(X0,122*S,FString::Printf(TEXT("%u updates     %.1f steps/s"),M.Updates,M.Rate),Soft);
        Label(X0,145*S,FString::Printf(TEXT("Plan %u     %.2f m to sphere"),M.History[1],FVector::Distance(L->Target,L->Fish->GetActorLocation())*.01),FLinearColor::White);
        Label(X0,170*S,FString::Printf(TEXT("Pitch %+.2f    Yaw %+.2f"),M.Reward,M.Best),Mint);
        Label(X0,195*S,FString::Printf(TEXT("School arrivals    %u / %u"),M.Wins,M.Completed),Soft);
        Label(X0,218*S,FString::Printf(TEXT("Prediction loss    %.4f"),M.History[2]*.0001),Soft);
        Label(X0,283*S,FString::Printf(TEXT("Level %u / 5    Recent %u / %u"),M.History[3]+1,M.History[5],M.History[6]),Mint);
        const TCHAR* Drive=M.History[4]==1 ? TEXT("REVERSE") : M.History[4]==2 ? TEXT("TURN CLEAR") : TEXT("FORWARD");
        Label(X0,305*S,FString::Printf(TEXT("%s    /    %s"),Drive,L->BallPeriod>0 ? TEXT("MOVING") : TEXT("STILL")),M.History[4] ? FLinearColor(1.f,.65f,.15f) : Soft);
        Label(X0,241*S,FString::Printf(TEXT("%u / %u samples"),M.Step,M.Budget),Soft);
        DrawRect(Soft.CopyWithNewOpacity(.25f),X0,266*S,218*S,4*S);
        DrawRect(Mint,X0,266*S,218*S*M.Step/FMath::Max(1u,M.Budget),4*S);
    }
    else if(L->Watching)
    {
        const auto& M=L->Stats;
        const float Left=30*S;
        DrawRect(Ink,16*S,58*S,245*S,217*S);
        Label(Left,70*S,TEXT("CNN + GRU     /     PPO"),Mint,1.1f);
        Label(Left,98*S,FString::Printf(TEXT("Attempt %u     Updates %u"),M.Attempt,M.Updates),Soft);
        Label(Left,119*S,FString::Printf(TEXT("%u / %u steps"),M.Step,M.Budget),FLinearColor::White);
        DrawRect(Soft.CopyWithNewOpacity(.22f),Left,141*S,217*S,4*S);
        DrawRect(Mint,Left,141*S,217*S*M.Step/FMath::Max(1u,M.Budget),4*S);
        Label(Left,156*S,FString::Printf(TEXT("Reward %+.2f     %.1f steps/s"),M.Reward,M.Rate),Soft);
        Label(Left,178*S,FString::Printf(TEXT("Sphere %.2f m    Best %.2f m"),FVector::Distance(L->Target,L->Fish->GetActorLocation())*.01,M.Best),Soft);
        Label(Left,205*S,FString::Printf(TEXT("Clean arrivals    %u / %u"),M.Wins,M.Completed),Mint);
        for(int i=0;i<12;++i)
        {
            FLinearColor Color=Soft.CopyWithNewOpacity(.18f);
            if(M.History[i]==1) Color=Mint;
            if(M.History[i]==2) Color=FLinearColor(1.f,.35f,.14f);
            if(M.History[i]==3) Color=Soft;
            DrawRect(Color,Left+i*18*S,231*S,15*S,7*S);
        }
        Label(Left,246*S,TEXT("Last 12     clean / hit / timeout"),Soft,.92f);
    }
    float X=W-290*S;
    DrawRect(Ink,X,58*S,274*S,606*S);
    for(int i=0;i<2;i++)
    {
        float Y=(69+290*i)*S;
        Label(X+9*S,Y,i?TEXT("02    RIGHT"):TEXT("01    LEFT"),Mint);
        Label(X+167*S,Y,TEXT("256 x 256   G8"),Soft);
        DrawTexture(L->Feeds[i],X+9*S,Y+21*S,256*S,256*S,0,0,1,1);
    }
    if(!Inspect)
    {
        DrawRect(Ink,16*S,H-244*S,245*S,188*S);
        auto* F=L->Fish.Get();
        Label(30*S,H-232*S,TEXT("TELEMETRY     /     SI"),Mint);
        Label(30*S,H-206*S,FString::Printf(TEXT("%5.2f m      %4.1f C      %.2f m/s"),L->Sensors[0],L->Sensors[1],F->GetVelocity().Size()*.01),FLinearColor::White);
        Label(30*S,H-183*S,FString::Printf(TEXT("%.2f m    %u hits    %.0f fps"),L->Travel,F->Collisions,L->RenderFPS),Soft);
        const TCHAR* Names[]={TEXT("THRUST"),TEXT("ROLL"),TEXT("PITCH"),TEXT("YAW")};
        for(int i=0;i<4;i++)
        {
            float Y=H-(151-22*i)*S;
            Label(30*S,Y-6*S,Names[i],Soft);
            DrawRect(Soft.CopyWithNewOpacity(.24f),108*S,Y,130*S,5*S);
            float V=F->Motors[i]*65*S;
            DrawRect(Mint,173*S+FMath::Min(0.f,V),Y,FMath::Abs(V),5*S);
            DrawRect(FLinearColor::White,(173+65*F->Commands[i])*S,Y-2*S,2*S,9*S);
        }
    }
    DrawRect(Ink,0,H-40*S,W,40*S);
    Label(20*S,H-28*S,L->School>=0?TEXT("C   camera      P   pause school      F8   save stereo      /      pitch and yaw in rad/s"):L->Watching?TEXT("B   brain / telemetry       J K   select unit       C   camera       P   pause       F8   save eyes       Alt + F4   stop"):TEXT("W S   thrust      A D   yaw      UP DOWN   pitch      Q E   roll      C   view      P   pause      .   step      R   reset      N   seed      F8   save eyes"),Soft);
}
