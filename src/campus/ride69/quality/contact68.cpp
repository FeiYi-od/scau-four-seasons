// SPDX-License-Identifier: MIT
// Standalone in-memory triangle queries. Coordinates in metres, Z points up.
// For two triangles with intersecting XY footprints their vertical difference
// is linear. Its minimum is at a projected vertex or a projected edge crossing.
#include <cmath>
#include <algorithm>
#include <vector>
#include <limits>
using std::max;
using std::min;
constexpr double BIG=1e12;
struct P {
    double x,y,z;
    P operator+(P b)const{return {x+b.x,y+b.y,z+b.z};}
    P operator-(P b)const{return {x-b.x,y-b.y,z-b.z};}
    P operator*(double k)const{return {x*k,y*k,z*k};}
    double operator[](int k)const{return k==0?x:(k==1?y:z);}
};
double dot(P a,P b){return a.x*b.x+a.y*b.y+a.z*b.z;}
double area(P a,P b){return a.x*b.y-a.y*b.x;}
double sq(P p){return dot(p,p);}
P low(P a,P b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
P high(P a,P b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Face {
    P v[3],lo,hi;
    Face(const P *verts,const int *indices) {
        for(int i=0;i<3;i++) v[i]=verts[indices[i]];
        lo=low(v[0],low(v[1],v[2]));hi=high(v[0],high(v[1],v[2]));
    }
    bool height(P p,double& z)const{
        P a=v[1]-v[0],b=v[2]-v[0],c=p-v[0];double det=area(a,b);
        if(std::abs(det)<1e-16)return false;
        double u=area(c,b)/det,t=area(a,c)/det;
        if(u< -1e-10||t< -1e-10||u+t>1.0000000001)return false;
        z=v[0].z+a.z*u+b.z*t;return true;
    }
};
struct Box {P lo,hi;int first,last,L=-1,R=-1;};
struct Hit {
    double d=BIG,vert=BIG;P point={};int kind=0;
    void add(P q,double z,int source){
        double h=q.z-z;
        if(source==1)vert=min(vert,h);
        if(h<d){point=q;d=h;kind=source;}
    }
};
bool outside(P lo,P hi,const Face& f,double dz){
    return lo.x>f.hi.x||lo.y>f.hi.y||hi.x<f.lo.x||hi.y<f.lo.y||f.lo.z-hi.z>dz+1e-12;
}
void vertical(const Face& a,const Face& b,Hit& hit){
    double z;
    for(P p:a.v)if(b.height(p,z))hit.add(p,z,1);
    for(P p:b.v)if(a.height(p,z))hit.add({p.x,p.y,z},p.z,2);
    for(int i=0;i<3;i++)for(int j=0;j<3;j++){
        P x=a.v[i],y=b.v[j],u=a.v[(i+1)%3]-x,v=b.v[(j+1)%3]-y;
        double det=area(u,v);if(std::abs(det)<1e-16)continue;
        double s=area(y-x,v)/det,t=area(y-x,u)/det;
        if(s< -1e-10||s>1.0000000001||t< -1e-10||t>1.0000000001)continue;
        hit.add(x+u*s,y.z+v.z*t,3);
    }
}
double clamp1(double x){return min(1.,max(0.,x));}
double point_plane(P p,const Face& a){
    P u=a.v[1]-a.v[0],v=a.v[2]-a.v[0],d=p-a.v[0];
    double uu=sq(u),vv=sq(v),uv=dot(u,v),x=dot(d,u),y=dot(d,v),det=uu*vv-uv*uv;
    if(det<=1e-30)return BIG;
    double s=(x*vv-uv*y)/det,t=(y*uu-uv*x)/det;
    if(s<0||t<0||s+t>1)return BIG;
    return sq(d-u*s-v*t);
}
double edges(P p,P q,P a,P b){
    P u=q-p,v=b-a,w=p-a;
    double uu=sq(u),vv=sq(v),uv=dot(u,v),x=dot(u,w),y=dot(v,w),det=uu*vv-uv*uv;
    if(uu<1.e-25&&vv<1.e-25)return sq(w);
    if(uu<1.e-25)return sq(w-v*clamp1(y/vv));
    if(vv<1.e-25)return sq(w+u*clamp1(-x/uu));
    double s=det>1.e-28?clamp1((uv*y-vv*x)/det):0.;
    double t=(uv*s+y)/vv;
    if(t<0){t=0;s=clamp1(-x/uu);}
    if(t>1){t=1;s=clamp1((uv-x)/uu);}
    return sq(w+u*s-v*t);
}
double separation(const Face& a,const Face& b,double d2){
    for(P p:a.v)d2=min(d2,point_plane(p,b));
    for(P p:b.v)d2=min(d2,point_plane(p,a));
    for(int i=0;i<3;i++)for(int j=0;j<3;j++)
        d2=min(d2,edges(a.v[i],a.v[(i+1)%3],b.v[j],b.v[(j+1)%3]));
    return d2;
}
double bbox2(P lo,P hi,const Face& f){
    return sq(high({0,0,0},high(lo-f.hi,f.lo-hi)));
}
struct Surface {
    std::vector<Face> fs;std::vector<Box> nodes;
    int build(int start,int end){
        auto& f=fs[start];int pos=(int)nodes.size();
        Box node={f.lo,f.hi,start,end};
        for(int i=start+1;i<end;i++){
            node.lo=low(node.lo,fs[i].lo);node.hi=high(node.hi,fs[i].hi);
        }
        nodes.push_back(node);
        if(end-start>6){
            P spread=node.hi-node.lo;int k=spread.x>spread.y?0:1;if(spread.z>spread[k])k=2;
            int m=(start+end)/2;
            std::nth_element(fs.begin()+start,fs.begin()+m,fs.begin()+end,[k](const Face& a,const Face& b){
                return a.lo[k]+a.hi[k]<b.lo[k]+b.hi[k];});
            int left=build(start,m),right=build(m,end);
            nodes[pos].L=left;nodes[pos].R=right;
        }
        return pos;
    }
    Surface(const P* v,const int* f,int n){
        fs.reserve(n);
        for(int i=0;i<n;i++)fs.emplace_back(v,f+3*i);
        build(0,n);
    }
    void query(int k,const Face& a,Hit& hit)const{
        auto& b=nodes[k];if(outside(b.lo,b.hi,a,hit.d))return;
        if(b.L>=0){query(b.L,a,hit);query(b.R,a,hit);return;}
        for(int i=b.first;i<b.last;i++)
            if(!outside(fs[i].lo,fs[i].hi,a,hit.d))vertical(a,fs[i],hit);
    }
    void nearest(int k,const Face& a,double& d2)const{
        auto& b=nodes[k];if(bbox2(b.lo,b.hi,a)>d2)return;
        if(b.L>=0){nearest(b.L,a,d2);nearest(b.R,a,d2);return;}
        for(int i=b.first;i<b.last;i++)
            if(bbox2(fs[i].lo,fs[i].hi,a)<=d2)d2=separation(a,fs[i],d2);
    }
    double height(int k,P p)const{
        auto& b=nodes[k];
        if(p.x<b.lo.x||p.y<b.lo.y||p.x>b.hi.x||p.y>b.hi.y)return -BIG;
        if(b.L>=0)return max(height(b.L,p),height(b.R,p));
        double z,top=-BIG;
        for(int i=b.first;i<b.last;i++)if(fs[i].height(p,z))top=max(top,z);
        return top;
    }
};
extern "C" {
Surface* mesh68(const P *v,const int *f,int n){return n>0?new Surface(v,f,n):nullptr;}
void drop68(Surface *s){delete s;}
void vertical68(Surface* s,const P *v,const int *f,int n,double *out){
    Hit q;for(int i=0;i<n;i++)s->query(0,Face(v,f+3*i),q);
    out[0]=q.d;out[1]=q.point.x;out[2]=q.point.y;out[3]=q.point.z;out[4]=q.kind;out[5]=q.vert;
}
double distance68(Surface* s,const P *v,const int *f,int n,double bound){
    double d2=bound*bound;
    for(int i=0;i<n;i++)s->nearest(0,Face(v,f+3*i),d2);
    return std::sqrt(d2);
}
double z68(Surface* s,double x,double y){return s->height(0,P{x,y,0});}
}
