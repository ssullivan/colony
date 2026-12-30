// First swept contact in meters. Input paths are relative to the target.
// No renderer or simulation data is available to this kernel.
namespace hull {
struct V {
    double x,y,z;
    V operator+(V a) const {return {x+a.x,y+a.y,z+a.z};}
    V operator-(V a) const {return {x-a.x,y-a.y,z-a.z};}
    V operator*(double k) const {return {k*x,k*y,k*z};}
    double dot(V a) const {return x*a.x+y*a.y+z*a.z;}
    V cross(V a) const {return {y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
    double length() const {return std::sqrt(dot(*this));}
    V unit() const {return *this*(1./std::max(length(),1.e-10));}
};
struct Box {
    V p,f,r,u;
    Box(V center,V axis,V up):p(center),f(axis.unit()) {
        r=up.cross(f);
        if (r.dot(r)<1.e-10) r=V{0.,1.,0.}.cross(f);
        r=r.unit();
        u=f.cross(r);
    }
    V nearest(V target) const {
        V d=target-p;
        return p+f*std::clamp(f.dot(d),-.14,.14)
                +r*std::clamp(r.dot(d),-.036,.036)+u*std::clamp(u.dot(d),-.045,.045);
    }
    double separation(double radius,bool ring,V& point) const {
        if (!ring) {point=nearest({}); return point.length()-radius;}
        // Minimize distance from torus centerline to the oriented box.
        // Restrict the search to the arc subtended by the bounding ball.
        double radial=std::sqrt(p.y*p.y+p.z*p.z);
        double mid=std::atan2(p.z,p.y);
        double span=radial>.152 ? std::asin(.152/radial) : 3.141592653589793;
        double best=1.e10,angle=mid;
        auto sample=[&](double a){
            V c{0.,.78*radius*std::cos(a),.78*radius*std::sin(a)};
            V q=nearest(c),delta=q-c;
            double d=delta.dot(delta);
            if(d<best-1.e-15) {best=d;point=q;angle=a;}
        };
        sample(mid);
        int n=radial>.152 ? 8 : 32;
        double step=2.*span/n;
        for(int j=0;j<=n;++j)sample(mid-span+j*step);
        for(int j=0;j<10;++j) {
            step*=.5;
            double a=angle;
            sample(a-step);sample(a+step);
        }
        return std::sqrt(best)-.22*radius;
    }
};
inline V read(const double* v){return {v[0],v[1],v[2]};}
}

// Rows contain relative hull center followed by its forward axis. Return
// fractional tick and actual hull point. A negative tick denotes no touch.
API void swept_hull(int count,int steps,int ring,double radius,const double* up,
                    const double* paths,double* out) {
    using namespace hull;
    V vertical=read(up);
    const double* base=paths;
    double* result=out;
#ifdef COLONY_LAUNCH_SWEEP
    #pragma omp parallel for num_threads(4) schedule(static,8) if(count>=64)
#endif
    for(int i=0;i<count;++i){
        double* out=result+4*i;
        const double* paths=base+6*i*(steps+1);
        out[0]=-1.;out[1]=out[2]=out[3]=0.;
        V p=read(paths),f=read(paths+3);
        for(int k=0;k<steps;++k){
            V q=read(paths+6*(k+1)),g=read(paths+6*(k+1)+3);
            V dp=q-p,df=g-f;
#ifdef COLONY_LAUNCH_SWEEP
            // The box fits inside a 0.152 m ball, including the touch tolerance.
            // An entire segment outside the torus slab cannot be a first hit.
            const double slab=(ring?.22*radius:radius)+.152;
            if((p.x>slab && q.x>slab)||(p.x<-slab && q.x<-slab)){
                p=q;f=g;continue;
            }
#endif
            double travel=dp.length();
#ifdef COLONY_LAUNCH_SWEEP
            if(ring){
                // Distance to the centerline can decrease by at most the
                // translation length. This bound also covers arbitrary turns.
                double radial=std::sqrt(p.y*p.y+p.z*p.z)-.78*radius;
                if(p.x*p.x+radial*radial>(slab+travel)*(slab+travel)){
                    p=q;f=g;continue;
                }
            }
#endif
            // Swept broad phase also retains complete between-sample hits.
            double limit=radius+.152+travel;
            if(p.dot(p)<=limit*limit){
                double inner=.56*radius-.152-travel;
                if(!ring || inner<=0 || p.y*p.y+p.z*p.z>=inner*inner){
                    double u=0.;
                    // Conservative advancement with a small contact tolerance.
                    // The angular bound grows as the forward axis approaches up.
                    V point;
                    for(int iter=0;iter<96;++iter){
                        V axis=f+df*u;
                        double gap=Box(p+dp*u,axis,vertical).separation(radius,ring!=0,point);
                        if(gap<=.00005){
                            out[0]=k+u;out[1]=point.x;out[2]=point.y;out[3]=point.z;break;
                        }
                        if(u>=1.)break;
                        double slope=travel+.304*df.length()/std::max(.05,vertical.cross(axis).length());
                        if(gap>slope*(1.-u)+.00005)break;
                        u=std::min(1.,u+gap/std::max(1.e-8,slope));
                    }
                }
            }
            if(out[0]>=0)break;
            p=q;f=g;
        }
    }
}
