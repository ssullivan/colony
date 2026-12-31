// CPU implementation of hull_rollout for the bounded commitment search.
#include <algorithm>
#include <cmath>
#include <emmintrin.h>

// Reduce projected spike tips directly into the 32 support directions.
// Avoid writing a dense frames x eyes x tips x directions scratch array.
extern "C" __declspec(dllexport) void hull_support(int n,int tips,const double* uv,
    const double* rays,double* output) {
    for(int i=0;i<n;++i,output+=32,uv+=2*tips) {
        for(int j=0;j<32;j+=8) {
            __m128d best[4],x[4],y[4];
            for(int k=0;k<4;++k) {
                x[k]=_mm_loadu_pd(rays+j+2*k);
                y[k]=_mm_loadu_pd(rays+32+j+2*k);
                best[k]=_mm_set1_pd(-INFINITY);
            }
            for(int m=0;m<tips;++m) {
                __m128d u=_mm_set1_pd(uv[2*m]),v=_mm_set1_pd(uv[2*m+1]);
                for(int k=0;k<4;++k)
                    best[k]=_mm_max_pd(best[k],_mm_add_pd(_mm_mul_pd(u,x[k]),_mm_mul_pd(v,y[k])));
            }
            for(int k=0;k<4;++k) _mm_storeu_pd(output+j+2*k,best[k]);
        }
    }
}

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

static void integrate(int n,int ticks,const double* state,const double* controls,
    double* path,double* poses,const double* displacement,double* checkpoint) {
    const double response=1.-std::exp(-dt/.09);
    for(int h=0;h<n;++h) {
        double R[9],v[3],w[3],m[5],pos[3]={};
        std::copy_n(state,9,R);
        std::copy_n(state+9,3,v);
        std::copy_n(state+12,3,w);
        std::copy_n(state+15,5,m);
        if(displacement) std::copy_n(displacement,3,pos);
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
        if(checkpoint) {
            std::copy_n(R,9,checkpoint);
            std::copy_n(v,3,checkpoint+9);
            std::copy_n(w,3,checkpoint+12);
            std::copy_n(m,5,checkpoint+15);
            // Keep the flow origin and displacement separate for exact replay.
            std::copy_n(state+20,3,checkpoint+20);
            std::copy_n(pos,3,checkpoint+23);
        }
        controls+=5*ticks;
    }
}

extern "C" __declspec(dllexport) void hull_path(int n,int ticks,const double* state,
    const double* controls,double* path,double* poses) {
    integrate(n,ticks,state,controls,path,poses,nullptr,nullptr);
}

extern "C" __declspec(dllexport) void hull_prefix(int ticks,const double* state,
    const double* controls,double* path,double* poses,double* checkpoint) {
    integrate(1,ticks,state,controls,path,poses,nullptr,checkpoint);
}

extern "C" __declspec(dllexport) void hull_resume(int n,int ticks,const double* checkpoint,
    const double* controls,double* path,double* poses) {
    integrate(n,ticks,checkpoint,controls,path,poses,checkpoint+23,nullptr);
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

// Clip the box to the end planes. Project the resulting vertices into
// the radial disk and check the segments of their convex hull. The box
// diameter is smaller than the cylinder radius, so a projection containing
// the center must already have a vertex inside the disk.
static bool cylinder_hit(const double* p,const double* a,double& angle) {
    constexpr double radius=.425;
    double box[8][3], clipped[32][3];
    int count=0;
    double best=radius*radius;
    bool found=false;
    auto consider=[&](double x,double y,double z) {
        const double d=y*y+z*z;
        if(d<=best) {
            best=d;
            found=true;
            angle=std::atan2(std::sqrt(d),-x)*57.29577951308232;
        }
    };
    for(int k=0;k<8;++k) {
        for(int i=0;i<3;++i) {
            box[k][i]=p[i];
            for(int j=0;j<3;++j)
                box[k][i]+=a[i*3+j]*half[j]*((k&(4>>j))?1.:-1.);
        }
        if(std::abs(box[k][0])<=radius) {
            std::copy_n(box[k],3,clipped[count++]);
            consider(box[k][0],box[k][1],box[k][2]);
        }
    }
    if(found) return true;
    for(int k=0;k<8;++k) for(int bit=1;bit<=4;bit*=2) {
        if(k&bit) continue;
        const double *u=box[k],*v=box[k|bit];
        for(double x:{-radius,radius}) {
            if((u[0]-x)*(v[0]-x)>=0.) continue;
            double t=(x-u[0])/(v[0]-u[0]);
            double* q=clipped[count++];
            for(int i=0;i<3;++i) q[i]=u[i]+t*(v[i]-u[i]);
            consider(q[0],q[1],q[2]);
        }
    }
    for(int i=0;i<count;++i) for(int j=0;j<i;++j) {
        const double *u=clipped[i],*v=clipped[j];
        double y=v[1]-u[1],z=v[2]-u[2],d=y*y+z*z;
        if(d<1.e-16) continue;
        double t=-(u[1]*y+u[2]*z)/d;
        if(t>0. && t<1.) consider(u[0]+t*(v[0]-u[0]),u[1]+t*y,u[2]+t*z);
    }
    return found;
}

static bool octahedron_hit(const double* p,const double* a,double& angle) {
    // First test the separating plane in the octant of the hull center.
    double extent=.425;
    for(int j=0;j<3;++j) {
        double projection=0.;
        for(int i=0;i<3;++i) projection+=(p[i]<0.?-1.:1.)*a[i*3+j];
        extent+=half[j]*std::abs(projection);
    }
    if(std::abs(p[0])+std::abs(p[1])+std::abs(p[2])>extent+1.e-12) return false;
    // Both convex polyhedra are small. Clip every edge against the
    // other polyhedron and use the longest segment to estimate contact.
    double best=-1.;
    auto clip=[&](const double* u,const double* v,bool hull) {
        double lo=0.,hi=1.;
        for(int i=0;i<(hull?8:6);++i) {
            double f=0.,g=0.,limit=hull?.425:half[i/2];
            for(int j=0;j<3;++j) {
                double n=hull?((i&(1<<j))?1.:-1.):a[j*3+i/2]*((i&1)?1.:-1.);
                f+=n*(u[j]-(hull?0.:p[j]));
                g+=n*(v[j]-u[j]);
            }
            if(std::abs(g)<1.e-12) {
                if(f>limit) return;
            } else if(g>0) hi=std::min(hi,(limit-f)/g);
            else lo=std::max(lo,(limit-f)/g);
            if(hi<lo) return;
        }
        double d=0.,q[3];
        for(int j=0;j<3;++j) {
            d+=(v[j]-u[j])*(v[j]-u[j]);
            q[j]=u[j]+(v[j]-u[j])*.5*(lo+hi);
        }
        double length=std::sqrt(d)*(hi-lo);
        if(length>best) {
            best=length;
            angle=std::atan2(std::hypot(q[1],q[2]),-q[0])*57.29577951308232;
        }
    };
    double verts[8][3];
    for(int k=0;k<8;++k) for(int i=0;i<3;++i) {
        verts[k][i]=p[i];
        for(int j=0;j<3;++j) verts[k][i]+=a[3*i+j]*half[j]*((k&(1<<j))?1.:-1.);
    }
    for(int k=0;k<8;++k) for(int bit=1;bit<=4;bit*=2)
        if(!(k&bit)) clip(verts[k],verts[k|bit],true);
    for(int i=0;i<6;++i) for(int j=0;j<i;++j) if(i/2!=j/2) {
        double u[3]={},v[3]={};
        u[i/2]=(i&1)?.425:-.425;
        v[j/2]=(j&1)?.425:-.425;
        clip(u,v,false);
    }
    return best>=0.;
}

struct SpikeDirs {
    double dirs[76][3];
    SpikeDirs() {
        constexpr double pi=3.141592653589793;
        const int counts[]={8,14,16,16,14,8};
        int k=0;
        for(int row=0;row<6;++row) for(int j=0;j<counts[row];++j) {
            const double t=(row+1)*pi/7.,s=j*2*pi/counts[row];
            dirs[k][0]=-std::cos(t);
            dirs[k][1]=std::sin(t)*std::cos(s);
            dirs[k++][2]=std::sin(t)*std::sin(s);
        }
    }
};

static bool spiky_hit(const double* p,const double* a,double& angle) {
    static const SpikeDirs tips;
    const double norm=p[0]*p[0]+p[1]*p[1]+p[2]*p[2];
    if(norm>.666*.666) return false;
    // Sphere against box, with tapered balls approximating the raised grid.
    double best=0.;
    bool found=false;
    auto test=[&](const double* d,double dist,double radius) {
        double q[3]={p[0],p[1],p[2]};
        for(int j=0;j<3;++j) {
            double u=0.;
            for(int i=0;i<3;++i) u+=a[3*i+j]*(dist*d[i]-p[i]);
            u=std::clamp(u,-half[j],half[j]);
            for(int i=0;i<3;++i) q[i]+=a[3*i+j]*u;
        }
        double r2=0.;
        for(int i=0;i<3;++i) r2+=(q[i]-dist*d[i])*(q[i]-dist*d[i]);
        if(r2>radius*radius) return;
        double depth=radius-std::sqrt(r2);
        if(!found || depth>best) {
            best=depth;
            found=true;
            angle=std::atan2(std::hypot(q[1],q[2]),-q[0])*57.29577951308232;
        }
    };
    test(p,0.,.425);
    for(const auto& d:tips.dirs) {
        const double axial=p[0]*d[0]+p[1]*d[1]+p[2]*d[2];
        if(axial<.20 || norm-axial*axial>.22*.22) continue;
        for(int k=0;k<=5;++k) test(d,.425+.016*k,.056-.0102*k);
    }
    return found;
}

static bool ring_hit(const double* p,const double* a,double& angle) {
    constexpr double major=.3315, minor=.0935;
    if(std::abs(p[0])>.25) return false;
    double y=p[1],z=p[2];
    // Alternate closest points on the tube centerline and oriented hull.
    // The contact angle is azimuth on the ring, measured from local +Y.
    for(int n=0;n<6;++n) {
        double radius=std::sqrt(y*y+z*z);
        if(radius<1.e-10 || (n==0 && std::abs(radius-major)>.25)) return false;
        double v[3]={0.,major*y/radius,major*z/radius},q[3]={p[0],p[1],p[2]};
        for(int j=0;j<3;++j) {
            double u=0.;
            for(int i=0;i<3;++i) u+=a[3*i+j]*(v[i]-p[i]);
            u=std::clamp(u,-half[j],half[j]);
            for(int i=0;i<3;++i) q[i]+=a[3*i+j]*u;
        }
        double r2=0.;
        for(int i=0;i<3;++i) r2+=(q[i]-v[i])*(q[i]-v[i]);
        y=q[1]; z=q[2];
        if(r2<=minor*minor) {
            angle=std::abs(std::atan2(z,y))*57.29577951308232;
            return true;
        }
    }
    return false;
}

static void touch(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output,bool edges,int shape=2) {
    for(int h=0;h<n;++h) {
        output[0]=-1.; output[1]=180.;
        for(int t=0;t<steps;++t) {
            const double *q=cube+t*9,*r=poses+t*9;
            double v[3],p[3],a[9];
            for(int i=0;i<3;++i) v[i]=path[3*t+i]-target[3*t+i];
            if(std::abs(v[0])>.90) continue;
              if(shape==3 && v[0]*v[0]+v[1]*v[1]+v[2]*v[2]>.58*.58) continue;
            for(int i=0;i<3;++i) {
                p[i]=q[i]*v[0]+q[i+3]*v[1]+q[i+6]*v[2];
                for(int j=0;j<3;++j)
                    a[i*3+j]=q[i]*r[j]+q[i+3]*r[j+3]+q[i+6]*r[j+6];
            }
            if(shape==5) {
                if(!ring_hit(p,a,output[1])) continue;
                output[0]=t;
                break;
            }
            if(shape==1) {
                if(!spiky_hit(p,a,output[1])) continue;
                output[0]=t;
                break;
            }
            if(!overlap(p,a)) continue;
            if(shape==3 || shape==4) {
                if(shape==4 ? !cylinder_hit(p,a,output[1]) : !octahedron_hit(p,a,output[1])) continue;
                output[0]=t;
                break;
            }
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

extern "C" __declspec(dllexport) void hull_cylinder(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output) {
    touch(n,steps,path,poses,target,cube,output,false,4);
}

extern "C" __declspec(dllexport) void hull_octahedron(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output) {
    touch(n,steps,path,poses,target,cube,output,false,3);
}

extern "C" __declspec(dllexport) void hull_spiky(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output) {
    touch(n,steps,path,poses,target,cube,output,false,1);
}

extern "C" __declspec(dllexport) void hull_ring(int n,int steps,const double* path,
    const double* poses,const double* target,const double* cube,double* output) {
    touch(n,steps,path,poses,target,cube,output,false,5);
}
