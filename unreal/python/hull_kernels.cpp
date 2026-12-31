// CPU implementation of hull_rollout for the bounded commitment search.
#include <algorithm>
#include <cmath>

namespace {
constexpr double dt=1./120., half[3]={.14,.036,.045};
constexpr double drag[3]={.55,3.,3.}, square[3]={.7,1.8,1.8};
constexpr double torque[3]={-120.,-650.,820.}, damping[3]={58.,420.,440.};
constexpr double inertia[3]={9.963,64.875,62.688};

void multiply(const double* a,const double* b,double* c) {
    for(int i=0;i<9;i+=3) for(int j=0;j<3;++j)
        c[i+j]=a[i]*b[j]+a[i+1]*b[3+j]+a[i+2]*b[6+j];
}

bool overlap(const double* p,const double* r) {
    for(int i=0;i<3;++i) {
        double dist=0.,rh=.425,rc=half[i];
        for(int j=0;j<3;++j) {
            dist+=p[j]*r[3*j+i];
            rh+=half[j]*std::abs(r[3*i+j]);
            rc+=.425*std::abs(r[3*j+i]);
        }
        if(std::abs(p[i])>rh || std::abs(dist)>rc) return false;
    }
    for(int i=0;i<3;++i) for(int a=0;a<3;++a) {
        int j=(i+1)%3,k=(i+2)%3,b=(a+1)%3,c=(a+2)%3;
        double reach=.425*(std::abs(r[3*j+a])+std::abs(r[3*k+a]))
            +half[b]*std::abs(r[3*i+c])+half[c]*std::abs(r[3*i+b]);
        if(std::abs(p[j]*r[3*k+a]-p[k]*r[3*j+a])>reach+1.e-9) return false;
    }
    return true;
}
}

extern "C" __declspec(dllexport) void hull_path(int n,int ticks,const double* state,
    const double* controls,double* path,double* poses) {
    const double response=1.-std::exp(-dt/.09);
    for(int h=0;h<n;++h) {
        double R[9],v[3],w[3],m[5],pos[3]={};
        std::copy_n(state,9,R);
        std::copy_n(state+9,3,v);
        std::copy_n(state+12,3,w);
        std::copy_n(state+15,5,m);
        for(int i=0;i<ticks*6;++i) {
            for(int j=0;j<5;++j) m[j]+=response*(controls[i/6*5+j]-m[j]);
            double water[]={v[0]-.04*std::sin((pos[2]+state[22]+4.5)/3.),
                            v[1]-.05*std::cos((pos[0]+state[20])/5.),v[2]};
            double f[3];
            for(int j=0;j<3;++j) {
                double q=R[j]*water[0]+R[3+j]*water[1]+R[6+j]*water[2];
                f[j]=-(drag[j]+square[j]*std::abs(q))*q;
            }
            f[0]+=2.1*m[0]; f[1]+=1.55*m[4];
            for(int j=0;j<3;++j) {
                v[j]+=dt/.9*(R[3*j]*f[0]+R[3*j+1]*f[1]+R[3*j+2]*f[2]);
                pos[j]+=dt*v[j];
                w[j]+=dt*(torque[j]*m[j+1]-damping[j]*w[j])/inertia[j];
            }
            double x=dt*w[0],y=dt*w[1],z=dt*w[2];
            double K[]={0.,-z,y,z,0.,-x,-y,x,0.},K2[9],D[9],change[9];
            multiply(K,K,K2);
            multiply(K2,K,D);
            for(int j=0;j<9;++j) D[j]=K[j]+.5*K2[j]+D[j]/6.;
            multiply(R,D,change);
            for(int j=0;j<9;++j) R[j]+=change[j];
            std::copy_n(pos,3,path); path+=3;
            std::copy_n(R,9,poses); poses+=9;
        }
        controls+=5*ticks;
    }
}

// When no hull vertex lies in the cube, clip both sets of edges to
// locate the longest intersection segment in the contact region.
static double edge_angle(const double* p,const double* a,double fallback) {
    double best=-1.e-12;
    for(int swap=0;swap<2;++swap) {
        for(int k=0;k<8;++k) for(int dim=0;dim<3;++dim) {
            if(k&(4>>dim)) continue;
            double start[3],delta[3],u[3],d[3];
            for(int j=0;j<3;++j) {
                double h=swap?.425:half[j];
                start[j]=h*((k&(4>>j))?1.:-1.);
                delta[j]=j==dim?2.*h:0.;
            }
            double lo=0.,hi=1.;
            for(int i=0;i<3;++i) {
                u[i]=swap?0.:p[i]; d[i]=0.;
                for(int j=0;j<3;++j) {
                    double r=swap?a[j*3+i]:a[i*3+j];
                    u[i]+=r*(start[j]-(swap?p[j]:0.));
                    d[i]+=r*delta[j];
                }
                double h=swap?half[i]:.425;
                if(std::abs(d[i])<1.e-12) {
                    if(std::abs(u[i])>h) hi=-1.;
                } else {
                    double x=(-h-u[i])/d[i],y=(h-u[i])/d[i];
                    lo=std::max(lo,std::min(x,y));
                    hi=std::min(hi,std::max(x,y));
                }
            }
            double length=std::round((hi-lo)*delta[dim]*1.e10)/1.e10;
            if(hi<lo || length<=best) continue;
            best=length;
            double q[3];
            for(int j=0;j<3;++j)
                q[j]=(swap?start[j]:u[j])+.5*(hi+lo)*(swap?delta[j]:d[j]);
            fallback=std::atan2(std::hypot(q[1],q[2]),-q[0])*57.29577951308232;
        }
    }
    return fallback;
}

static void touch(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output,bool edges) {
    for(int h=0;h<n;++h) {
        output[0]=-1.; output[1]=180.;
        for(int t=0;t<steps;++t) {
            const double *q=cube+t*9,*r=poses+t*9;
            double v[3],p[3],a[9];
            for(int i=0;i<3;++i) v[i]=path[3*t+i]-target[3*t+i];
            if(std::abs(v[0])>.90) continue;
            for(int i=0;i<3;++i) {
                p[i]=q[i]*v[0]+q[i+3]*v[1]+q[i+6]*v[2];
                for(int j=0;j<3;++j)
                    a[i*3+j]=q[i]*r[j]+q[i+3]*r[j+3]+q[i+6]*r[j+6];
            }
            if(!overlap(p,a)) continue;
            output[0]=t;
            double best=1.e9;
            for(int k=0;k<8;++k) {
                double u[3];
                for(int i=0;i<3;++i) {
                    double offset=0.;
                    for(int j=0;j<3;++j) offset+=a[i*3+j]*half[j]*((k&(4>>j))?1.:-1.);
                    u[i]=p[i]+offset;
                }
                double depth=std::max({std::abs(u[0]),std::abs(u[1]),std::abs(u[2])});
                if(depth<best) {
                    best=depth;
                    output[1]=std::atan2(std::hypot(u[1],u[2]),-u[0])*57.29577951308232;
                }
            }
            if(edges && best>.425) output[1]=edge_angle(p,a,output[1]);
            break;
        }
        output+=2; path+=steps*3; poses+=steps*9;
    }
}

extern "C" __declspec(dllexport) void hull_touch(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output) {
    touch(n,steps,path,poses,target,cube,output,false);
}

extern "C" __declspec(dllexport) void hull_edges(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output) {
    touch(n,steps,path,poses,target,cube,output,true);
}
