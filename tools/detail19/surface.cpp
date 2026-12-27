// Bake the material response into the second UV set. RGB = occlusion, roughness, metalness.
#include <cstdio>
#include <cmath>
#include <algorithm>
#include <vector>
using namespace std;
const int N=4096;
struct Vertex{float x,y,z,u,v,s,t;};
struct Pixel{unsigned char ao,r,m;};
vector<Pixel> out(N*N);
float noise(int x,int y){
 unsigned h=unsigned(x)*374761393u+unsigned(y)*668265263u;
 h=(h^(h>>13))*1274126177u;return ((h^(h>>16))&65535)/65535.f-.5f;
}
float wave(float x,float y){
 int i=floor(x),j=floor(y);float a=x-i,b=y-j;
 return (1-b)*((1-a)*noise(i,j)+a*noise(i+1,j))+b*((1-a)*noise(i,j+1)+a*noise(i+1,j+1));
}
int main(int argc,char**argv){
 int gun=atoi(argv[1]),part;
 vector<Pixel> orm(1024*1024);
 if(gun==1)fread(orm.data(),3,orm.size(),stdin);
 Vertex p[3];
 while(fread(&part,4,1,stdin)==1&&fread(p,sizeof(Vertex),3,stdin)==3){
 for(auto &v:p){v.s=v.s*N-.5f;v.t=v.t*N-.5f;}
 auto [a,b,c]=p;
 float det=(b.t-c.t)*(a.s-c.s)+(c.s-b.s)*(a.t-c.t);
 if(abs(det)<1e-7)continue;
 int x0=max(0,int(ceil(min({a.s,b.s,c.s})))),x1=min(N-1,int(max({a.s,b.s,c.s})));
 int y0=max(0,int(ceil(min({a.t,b.t,c.t})))),y1=min(N-1,int(max({a.t,b.t,c.t})));
 for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
 float l=((b.t-c.t)*(i-c.s)+(c.s-b.s)*(j-c.t))/det;
 float m=((c.t-a.t)*(i-c.s)+(a.s-c.s)*(j-c.t))/det,n=1-l-m;
 if(min({l,m,n})<-.0001f)continue;
 #define mix(q) (l*a.q+m*b.q+n*c.q)
 float x=mix(x),y=mix(y),z=mix(z),r=115,metal=211,ao=250;
 bool wood=gun==0&&part==1&&((x>.075f)||(x<-.194f&&x>-.37f&&y<.087f)||(x>-.012f&&y<-.02f));
 bool poly=(gun==3&&part==2)||(gun==4&&part>=8&&y<.01f)||(gun==2&&part==1&&(x>.085f||y<-.01f||x<-.18f&&x>-.35f));
 float u=x+.19f*z,v=y+.61f*z;
 float grain=wave(u*95,v*2800),cloud=wave(u*42,v*38),fine=noise(i,j);
 if(gun==1){
 Pixel s=orm[(int(mix(u)*1024)&1023)+1024*(int(mix(v)*1024)&1023)];
 r=s.r*.86+16;metal=s.m*.92+9;ao=max(40,int(s.ao));
 }else if(wood){
 float ring=v*950+sin(70*u+v*120)*1.2+sin(35*u)*2;
 r=131+sin(ring)*11+wave(u*43,ring*1.6)*38;metal=10;
 }else if(poly){
 r=166+fine*32+wave(u*1200,v*1250)*42;metal=17;
 }else if(gun==2&&part>1){r=145+sin(x*1700)*7;metal=174;}
 else if(part==0){r=142;metal=174;}
 else if(gun>=3){r=102;metal=185;}
 float scuff=wave(u*8,v*4000);
 r+=cloud*34+grain*30+fine*15;
 if(scuff>.405f&&!poly){r-=27;metal+=12;}
 auto clamp8=[](float f){return (unsigned char)clamp(f,1.f,255.f);};
 out[j*N+i]={clamp8(ao),clamp8(r),clamp8(metal)};
 }}
 // Extend island borders before downsampling to avoid dark mip seams.
 for(int pass=0;pass<6;pass++){
 auto prev=out;
 for(int k=N;k<N*N-N;k++)if(!prev[k].ao)for(int d:{1,-1,N,-N})if(prev[k+d].ao){out[k]=prev[k+d];break;}
 }
 for(auto &p:out)if(!p.ao)p={250,133,160};
 fwrite(out.data(),3,out.size(),stdout);
}
