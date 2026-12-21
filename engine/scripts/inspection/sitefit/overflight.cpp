// SPDX-License-Identifier: MIT
// Ortho depth pass over the actual signed render triangles, in metres.
// This is an offline map compiler. It is not linked into the browser.
#include <algorithm>
#include <cmath>
#include <cstdint>
using namespace std;
struct P {float x,y,z;};
struct Face{P a,b,c;uint8_t r,g,bv,k;};
struct Sample{float h;uint8_t r,g,b,k;};
static_assert(sizeof(Face)==40 && sizeof(Sample)==8,"Unexpected alignment");
static uint8_t u8(float x){return uint8_t(min(255.f,max(0.f,x+.5f)));}
static float noise(uint32_t v){
    v^=v>>16;v*=0x7feb352d;v^=v>>15;v*=0x846ca68b;v^=v>>16;
    return (v&65535)/65535.f;
}
static void coord(P& p,float x,float z,float scale){p.x=(p.x-x)*scale-.5f;p.z=(p.z-z)*scale-.5f;}
// Sample the survey in narrow scanlines. This avoids a second entire
// metre grid and a full copy of each mask when baking a large atlas.
extern "C" void substrate(int w,int h,float s,Sample* buf,int left,int top,int nx,int ny,const int16_t* grid,const uint8_t* wet) {
    for(int z=0;z<h;z++){
        float v=(z+top+.5f)/(s*2.f);int j=min(ny-2,(int)v);v-=j;
        for(int x=0;x<w;x++){
            float u=(x+left+.5f)/(s*2.f);int i=min(nx-2,(int)u);u-=i;
            int k=j*nx+i;
            float a=grid[k],b=grid[k+1],c=grid[k+nx],d=grid[k+nx+1];
            float y=(a+(b-a)*u+(c-a)*v+max(0.f,u+v-1.f)*(a-b-c+d))*.01f-.45f;
            bool lake=wet[k+(u>.5f)+(v>.5f)*nx];
            buf[z*w+x]=lake?Sample{y,53,107,103,252}:Sample{y,131,162,97,253};
        }
    }
}
extern "C" void place(int width,int height,float x,float z,float scale,Sample* buf,
                      int left,int top,int stride,int rows,int count,const Face* triangles,
                      const float* uv,int tw,int th,const uint8_t* texels){
    for(int i=0;i<count;i++){
        auto t=triangles[i];auto a=t.a,b=t.b,c=t.c;
        if(max({a.y,b.y,c.y})>138||min({a.y,b.y,c.y})< -105)continue;
        coord(a,x,z,scale);coord(b,x,z,scale);coord(c,x,z,scale);
        int l=max(0,int(ceil(min({a.x,b.x,c.x})))),r=min(stride-1,int(floor(max({a.x,b.x,c.x}))));
        int u=max(0,int(ceil(min({a.z,b.z,c.z})))),d=min(rows-1,int(floor(max({a.z,b.z,c.z}))));
        if(l>r||u>d||max(r-l,d-u)>int(480*scale))continue;
        // Test the authored span before clipping. Otherwise a kilometre-
        // wide fallback triangle becomes eligible in a small preview.
        l=max(l,left);r=min(r,left+width-1);u=max(u,top);d=min(d,top+height-1);
        if(l>r||u>d)continue;
        b.x-=a.x;b.y-=a.y;b.z-=a.z;c.x-=a.x;c.y-=a.y;c.z-=a.z;
        float det=b.x*c.z-b.z*c.x;
        if(fabs(det)<.00001f)continue;
        float one=1.f/det;
        for(int j=u;j<=d;j++)for(int k=l;k<=r;k++){
            float along=((k-a.x)*c.z-(j-a.z)*c.x)*one;
            float across=((j-a.z)*b.x-(k-a.x)*b.z)*one;
            if(along<-.00001f||across<-.00001f||along+across>1.00001f)continue;
            float y=a.y+along*b.y+across*c.y;
            auto &p=buf[(j-top)*width+(k-left)];
            // Unmodelled grass is a fallback only. A surveyed embankment
            // can sit metres above a cut plaza or a real sunken stair.
            // The authored visible surface always wins this first test.
            if(p.k!=253&&y<p.h-.00005f)continue;
            if(!uv){p={y,t.r,t.g,t.bv,t.k};continue;}
            const float* st=uv+6*i;
            float u=st[0]+along*(st[2]-st[0])+across*(st[4]-st[0]);
            float v=st[1]+along*(st[3]-st[1])+across*(st[5]-st[1]);
            if(!isfinite(u)||!isfinite(v))continue;
            int tx=min(tw-1,int((u-floor(u))*tw)),ty=min(th-1,int((v-floor(v))*th));
            const auto* pixel=texels+4*(ty*tw+tx);
            if(pixel[3]<110)continue;
            p={y,u8(pixel[0]*t.r/255.f),u8(pixel[1]*t.g/255.f),u8(pixel[2]*t.bv/255.f),t.k};
        }
    }
}
extern "C" void canopies(int w,int h,float x,float z,float s,Sample* buf,
                        int left,int top,int stride,int rows,int n,const float* trees){
    for(int i=0;i<n;i++){
        auto t=trees+i*6;
        float height=t[4],r=t[3]*.87f;
        int type=round(t[5]);
        float a=(t[0]-x)*s,b=(t[2]-z)*s;
        for(int j=0;j<10;j++){
            float angle=j*2.399963f,dist=j?r*(.29f+.356f*noise(i*211+j)):0;
            float rx=(a+dist*cos(angle)*s),ry=(b+dist*sin(angle)*s);
            float radius=r*(j?.24f+.33f*noise(i*317+j):.66f)*s;
            float tip=t[1]+height-(dist*.44f+r*.27f*noise(i*131+j));
            float mix=.80f+.45f*noise(i*629+j);
            int minX=max(left,int(floor(rx-radius))),maxX=min(left+w-1,int(ceil(rx+radius)));
            for(int v=max(top,int(floor(ry-radius)));v<=min(top+h-1,int(ceil(ry+radius)));v++)
            for(int u=minX;u<=maxX;u++){
                float d=((u-rx)*(u-rx)+(v-ry)*(v-ry))/(radius*radius);
                auto &p=buf[(v-top)*w+(u-left)];
                auto f=noise(v*stride+u+i);
                if(d>1.07f-.18f*f)continue;
                if(s>3.f){
                    float spray=noise((v/3)*1093+u/3+i);
                    if(d>.41f+spray*.95f&&f<.43f)continue;
                    f=.63f*spray+.37f*f;
                }
                float y=tip-radius*(1.f-sqrt(max(.001f,1.f-d)))/s+f*.21f;
                if(y<p.h)continue;
                float q=mix*(.83f+.21f*f)*(1.-d*.24f);
                bool flower=(type==2||type==3||type==6)&&noise(i*97+j)>.51f;
                if(flower)p={y,u8(196*q),u8(144*q),u8(149*q),251};
                else p={y,u8((66+17*noise(i))*q),u8((106+23*noise(i))*q),u8((53+13*noise(i*14))*q),250};
            }
        }
    }
}
// Short-range ambient occlusion only. Direct sunlight is sampled in the game.
extern "C" void develop(int w,int h,float s,const Sample* buf,uint8_t* rgb,uint8_t* depth){
    for(int v=0,i=0;v<h;v++)for(int u=0;u<w;u++,i++){
        auto p=buf[i];
        float red=p.r,green=p.g,blue=p.b;
        float q=noise((v/12)*1379+u/12),d=noise(i);
        int k=p.k;
        if(k==4||k==7||k==8||k==9||k==253){
            float greenfield=.85f+.04f*q+.11f*d+.037f*sin((u+v)*.07f);
            red*=.72f*greenfield;green*=.85f*greenfield;blue*=.77f*greenfield;
        }else if(k==3||k==6||k==70){
            red=69;green=108;blue=119;
        }else if(k==5){
            red*=.9f;green*=.92f;blue*=.96f;
        }else if(k==252){
            red=51+4*q;green=106+4*q;blue=106+4*q;
        }
        float shadow=0;
        if(k!=252)for(int j=0;j<8;j++){
            int x=(j%3)-1,y=(j/3)-1;
            if(j==4){x=1;y=1;}
            float amount=0;
            for(int r=2;r<24;r*=3){
                int xx=u+x*r,yy=v+y*r;
                if(xx<0||yy<0||xx>=w||yy>=h)continue;
                float dh=buf[yy*w+xx].h-p.h;
                amount=max(amount,min(1.f,(dh*s-.6f)/r));
            }
            shadow+=amount;
        }
        float gain=1.f-(s>3.f?.049f:.061f)*shadow;
        rgb[i*3]=u8(red*gain);
        rgb[i*3+1]=u8(green*gain);
        rgb[i*3+2]=u8(blue*gain);
        depth[i]=u8((p.h+40.f)*1.62f);
    }
}
