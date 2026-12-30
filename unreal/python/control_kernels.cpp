// Optional CPU kernels. Keep cell order, precision, and NumPy's decay values.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
#define API extern "C" __declspec(dllexport)
#include "swept_hull.h"

API void read_grid(int n,const int* ids,const int* tags,const int* times,int tick,
                   const double* origin,double size,double radius,double inner,
                   int* selected,double* xyz,int* ages,int* stale,int* counts) {
    int keep=0,drop=0;
    for(int i=0;i<n;++i) {
        int j=ids[i], age=tick-times[j];
        double x=(tags[3*j]+.5)*size, y=(tags[3*j+1]+.5)*size,z=(tags[3*j+2]+.5)*size;
        double a=x-origin[0],b=y-origin[1],c=z-origin[2];
        double d=std::sqrt(a*a+b*b+c*c);
        if(age>=300 || d>radius+.25) { stale[drop++]=j; continue; }
        if(d<=inner || d>radius) continue;
        selected[keep]=j;
        ages[keep]=age;
        xyz[keep*3]=x; xyz[keep*3+1]=y; xyz[keep*3+2]=z;
        ++keep;
    }
    counts[0]=keep; counts[1]=drop;
}

// Only cells in this shell contribute to the context. One zero-padded
// plane on each side rules out edge wrapping and adjacent-shell leakage.
API int features(int n,const double* xyz,const double* w,const int* ages,
                 const double* pos,double size,const double* decay,float* out) {
    if(n<=0) return 1;
    thread_local std::vector<int> keys;
    thread_local std::vector<float> table;
    keys.resize(n*3);
    int lo[3]={},hi[3]={};
    for(int i=0;i<3*n;++i) {
        int k=static_cast<int>(std::floor(xyz[i]/size));
        keys[i]=k;
        int axis=i%3;
        if(i<3) lo[axis]=hi[axis]=k;
        else {lo[axis]=std::min(lo[axis],k); hi[axis]=std::max(hi[axis],k);}
    }
    int dims[3];
    for(int k=0;k<3;++k) {
        dims[k]=hi[k]-lo[k]+3;
        if(dims[k]>100 || dims[k]<3) return 0;
    }
    int sx=dims[1]*dims[2],sy=dims[2];
    table.assign(dims[0]*sx,0.f);
    for(int i=0;i<n;++i) {
        int j=(keys[3*i]-lo[0]+1)*sx+(keys[3*i+1]-lo[1]+1)*sy+(keys[3*i+2]-lo[2]+1);
        keys[i]=j;
        table[j]=static_cast<float>(w[i]);
    }
    const int offsets[]={sx,sy,1,-sx,-sy,-1};
    for(int i=0;i<n;++i) {
        double dx=xyz[3*i]-pos[0],dy=xyz[3*i+1]-pos[1],dz=xyz[3*i+2]-pos[2];
        double r=std::sqrt(dx*dx+dy*dy+dz*dz),a=std::abs(w[i]);
        float* f=out+14*i;
        f[0]=float(w[i]/4); f[1]=float(a/4); f[2]=w[i]>0; f[3]=float(ages[i]/100.);
        f[4]=float(size*2); f[5]=float(std::min(r,12.)/12);
        f[6]=float(std::abs(dz)/(r+.01)); f[7]=float(a*decay[ages[i]]/4);
        f[8]=r<1.; f[9]=r<4.;
        int p=0,q=0;
        float upper=-1.e20f,lower=1.e20f;
        for(int d:offsets) {
            float v=table[keys[i]+d];
            p+=v>0; q+=v<0;
            upper=std::max(upper,v); lower=std::min(lower,v);
        }
        f[10]=float(p/6.); f[11]=float(q/6.); f[12]=upper/4; f[13]=lower/4;
    }
    return 1;
}

API void octants(int n,int count,const double* centers,const double* sides,
                  const double* origin,const double* points,int* votes) {
    for(int i=0;i<n;++i) {
        const double half=sides[i]*.5;
        bool free=false,hit=false;
        for(int j=0;j<count && !hit;++j) {
            double enter=0.,leave=1.e100,len=0.;
            hit=true;
            for(int k=0;k<3;++k) {
                double d=centers[i*3+k]-origin[k];
                double r=points[j*3+k]-origin[k];
                double inv=1./(std::abs(r)<1.e-9 ? 1.e-9:r);
                double a=(d-half)*inv,b=(d+half)*inv;
                enter=std::max(enter,std::min(a,b));
                leave=std::min(leave,std::max(a,b));
                len+=r*r;
                hit &= std::abs(r-d)<half;
            }
            if(enter<std::min(leave,1.-sides[i]*.75/std::max(.001,std::sqrt(len)))) free=true;
        }
        votes[2*i]+=hit;
        votes[2*i+1]+=free && !hit;
    }
}
