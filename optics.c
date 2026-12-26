static inline int min(int a,int b){return a<b?a:b;}
static inline int max(int a,int b){return a>b?a:b;}
__attribute__((export_name("expose")))
void expose(float *depth,float *light,short *low,short *high,double focus,double range,float *radial,unsigned short *patches,float *integral,unsigned char *bits,int fine){
 int x0=256,x1=-1,y0=256,y1=-1;
 int levels=fine?255:15;
 for(int i=0;i<(fine?65536:32768);i++)bits[i]=0;
 for(int i=0;i<1024;i++)patches[i]=0;
 for(int y=0;y<256;y++)if(high[y]>=0){
  x0=min(x0,low[y]);x1=max(x1,high[y]);y0=min(y0,y);y1=y;
 }
 if(x1<0)return;
 for(int x=x0;x<=x1+1;x++)integral[y0*257+x]=0;
 double far=1/range,power=1/focus;
 for(int y=y0;y<=y1;y++){
  double sum=0;
  int j=(y+1)*257+x0;
  integral[j]=0;
  for(int i=y*256+x0,end=y*256+x1;i<=end;i++){
   double z=(double)depth[i]*radial[i];
   depth[i]=z;
   if(z<=far)light[i]=0;
   else {
    double t=2.5*(1-far/z),l=light[i]*(t<1?t:1);
    light[i]=l;sum+=l;
   }
   j++;integral[j]=sum+integral[j-257];
  }
 }
 for(int y=y0;y<=y1;y++){
  int start=low[y],end=high[y];
  for(int x=start,i=y*256+x;x<=end;x++,i++){
   double v=light[i],d=depth[i]-power;
   light[i]=0;depth[i]=0;
   if(!v)continue;
   int r=min(13,(int)(124*__builtin_fabs(d)+.5));
   if(r){
    int a=max(x0,x-r),b=min(x1,x+r)+1,h=max(y0,y-r)*257,k=(min(y1,y+r)+1)*257;
    v=((double)integral[k+b]-integral[k+a]-integral[h+b]+integral[h+a])/((2*r+1)*(2*r+1));
   }
   // Even pixels occupy the high nibble. Pool the quantized signal only.
   int q=min(levels,max(0,(int)(levels*v+.5)));
   if(fine)bits[i]=q;
   else bits[i>>1]|=q<<((1-(i&1))*4);
   patches[(y>>3)*32+(x>>3)]+=q;
  }
 }
}
