// Optional launch-only kernels. The legacy DLL remains usable for exact comparisons.
#include <algorithm>
#include <cmath>
#include <cstdint>
#define API extern "C" __declspec(dllexport)
#define COLONY_LAUNCH_SWEEP
#include "swept_hull.h"

// Generate the original five uncertainty samples in their original order.
// No resampling of time, steering lanes, or control candidates.
API void launch_paths(int count,int steps,int perturbed,const double* basis,
                      const double* reach,const double* lag,const double* directions,
                      const double* target,const double* times,const double* drift,
                      const double* center,const double* blend,const double* spread,
                      const double* tangent,double* paths) {
    const int stride=(steps+1)*6;
    const int group=count*stride;
    #pragma omp parallel for num_threads(4) schedule(static) if(count>=64)
    for(int i=0;i<count;++i){
        const int row=i/5;
        double* out=paths+i*stride;
        for(int k=0;k<3;++k){
            out[k]=-target[k];
            out[k+3]=basis[k];
        }
        if(perturbed) for(int l=1;l<5;++l)
            for(int k=0;k<6;++k)out[l*group+k]=out[k];
        for(int j=0;j<steps;++j){
            out+=6;
            const double dist=reach[row*steps+j];
            const double a=std::min(1.,lag[i]/times[j]);
            const double b=std::min(1.,times[j]/(lag[i]*2.));
            for(int k=0;k<3;++k){
                const double f=basis[k],d=directions[i*3+k];
                const double desired=perturbed?d+(1.-blend[row*steps+j])*(center[j*3+k]-d):d;
                out[k]=dist*(desired+a*(f-desired))+drift[j]*basis[k+3]-target[3*(j+1)+k];
                out[3+k]=f+b*(desired-f);
                if(perturbed){
                    double dv=.06*dist*f;
                    double dx=spread[j]*tangent[3*i+k];
                    out[group+k]=out[k]-dv;
                    out[2*group+k]=out[k]+dv;
                    out[3*group+k]=out[k]-dx;
                    out[4*group+k]=out[k]+dx;
                    for(int l=1;l<5;++l)out[l*group+3+k]=out[3+k];
                }
            }
        }
    }
}

inline double drag(double v){return v*(.55+.7*std::abs(v));}

// The calibrated Surge network, in the same double precision as Envelope.forecast.
// Only delayed feedback commands need the two-layer gain calculation.
API void launch_motor(int count,int steps,int delay,const double* state,const double* history,
                      const double* weights,const double* controls,double* speed){
    const double dt=state[0],decay=state[1],top=state[4],scale=state[5],strength=state[6],flow=state[7];
    const double* b=weights+96;
    const double* q=b+16;
    const double* d=q+32;
    for(int i=0;i<count;++i){
        double v=state[2],m=state[3],queue[5]={};
        for(int k=0;k<delay;++k)queue[k]=history[k];
        for(int j=0;j<steps;++j){
            double u=*controls++,tail;
            if(std::isnan(u))tail=0.;
            else if(u>=1.59)tail=1.;
            else{
                bool economy=std::abs(u-.8)<=1.e-8+1.e-5*.8;
                double goal=economy?.5*top:std::clamp(u,-top,top);
                double trim=std::clamp(scale*drag(goal-flow)/(2.1*strength),-1.,1.);
                double e=goal-v;
                double x[]={std::abs(e),std::abs(trim),std::abs(m),scale/strength,delay/4.,double(economy)};
                double p=0.,r=0.;
                for(int k=0;k<16;++k){
                    double t=0.;
                    for(int l=0;l<6;++l)t+=x[l]*weights[k*6+l];
                    double a=std::tanh(t+b[k]);
                    p+=a*q[k];
                    r+=a*q[16+k];
                }
                const double kp=1./(1.+std::exp(-(p+d[0]))),kd=1./(1.+std::exp(-(r+d[1])));
                tail=std::clamp(trim+5*kp*e-1.25*kd*(m-trim),-1.,1.);
            }
            if(delay)std::swap(tail,queue[j%delay]);
            m=decay*m+(1.-decay)*tail;
            v+=dt*(2.1*strength*m-scale*drag(v-flow))/.9;
            *speed++=v;
        }
    }
}
