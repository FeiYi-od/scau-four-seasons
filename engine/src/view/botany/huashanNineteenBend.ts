// SPDX-License-Identifier: MIT
// Huashan 19. Apply to the two existing, surveyed specimens in gust().
// The offsets at the first fork and the elbow use the photo fits from
// 86–88 and 89–91 s. All instances keep their original base and matrix.
export const bend19=/*glsl*/`
  if(root.x< -1299.05 && root.x> -1318.85 && instanceColor.b>.95){
    bool elbow=abs(root.x+1318.82)<.007 && abs(root.z+359.39)<.007;
    bool inclined=abs(root.x+1299.08)<.007 && abs(root.z+360.62)<.007;
    if(elbow || inclined){
      float above=max(0.,p.y*instanceMatrix[1].y);
      vec2 shift;
      if(elbow){
        // Short, near-horizontal limb below the fork. Keep the crown
        // over the grass and prevent the tips from reaching the road.
        shift=vec2(.96,.82)*smoothstep(0.,2.32,above)
             +vec2(1.64,1.51)*smoothstep(1.05,2.13,above)
             -vec2(.47,.54)*smoothstep(4.3,8.1,above);
      }else{
        // The plaque remains clear below this leaning stem in frame 90.
        float span=min(4.9,above)-.72*smoothstep(5.4,9.4,above);
        shift=span*vec2(.08,.475);
      }
      // Resolve the world offset in the two scaled local axes. The
      // tree transforms include random rotation and anisotropic scale.
      vec2 eastAxis=instanceMatrix[0].xz,frontAxis=instanceMatrix[2].xz;
      p.x+=dot(shift,eastAxis)/dot(eastAxis,eastAxis);
      p.z+=dot(shift,frontAxis)/dot(frontAxis,frontAxis);
    }
  }
`
