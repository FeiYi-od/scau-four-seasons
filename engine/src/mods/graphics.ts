// SPDX-License-Identifier: MIT
// Optional renderers borrow the same Three.js instance and loaders as View.
export {Group,Vector2,Vector3,Vector4,Mesh,MeshBasicMaterial,MeshStandardMaterial,CylinderGeometry,BoxGeometry,
  SphereGeometry,RingGeometry,PlaneGeometry,ShaderMaterial,LineBasicMaterial,BufferGeometry,Float32BufferAttribute,
  LineSegments,DoubleSide,CanvasTexture,Sprite,SpriteMaterial,SRGBColorSpace,TextureLoader,RepeatWrapping,Triangle,
  BufferAttribute,Box3,TubeGeometry,CatmullRomCurve3} from 'three'
export {CapsuleGeometry,DataTextureLoader,InterleavedBuffer,Line3,LinearSRGBColorSpace} from 'three'
export {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
export {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
export {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Shared material, geometry and view primitives for isolated solo sessions.
export {
  DataUtils,Ray,IcosahedronGeometry,ConeGeometry,GreaterDepth,OctahedronGeometry,AnimationAction,
  ACESFilmicToneMapping,AdditiveAnimationBlendMode,AdditiveBlending,AmbientLight,AnimationClip,
  AnimationMixer,AnimationUtils,BackSide,BatchedMesh,Bone,Camera,CircleGeometry,ClampToEdgeWrapping,
  Color,ColorManagement,CompressedTexture,Curve,Data3DTexture,DataTexture,DefaultLoadingManager,
  DepthTexture,DirectionalLight,DynamicDrawUsage,EquirectangularReflectionMapping,Euler,
  ExtrudeGeometry,FileLoader,FloatType,FogExp2,FrontSide,Frustum,HalfFloatType,HemisphereLight,
  ImageUtils,InstancedBufferAttribute,InstancedBufferGeometry,InstancedInterleavedBuffer,
  InstancedMesh,Int16BufferAttribute,Int8BufferAttribute,InterleavedBufferAttribute,
  InterpolateDiscrete,InterpolateLinear,LOD,LatheGeometry,LessEqualCompare,Light,Line,LinearFilter,
  LinearMipMapLinearFilter,LinearMipmapLinearFilter,LinearMipmapNearestFilter,Loader,LoaderUtils,
  LoadingManager,LoopOnce,LoopRepeat,Material,MathUtils,Matrix3,Matrix4,MeshDepthMaterial,
  MeshDistanceMaterial,MeshLambertMaterial,MeshMatcapMaterial,MeshPhongMaterial,MeshPhysicalMaterial,
  MirroredRepeatWrapping,NearestFilter,NearestMipmapLinearFilter,NearestMipmapNearestFilter,
  NoColorSpace,NormalBlending,NumberKeyframeTrack,Object3D,OrthographicCamera,PCFShadowMap,Path,
  PerspectiveCamera,Plane,PointLight,Points,PointsMaterial,PropertyBinding,Quaternion,
  QuaternionKeyframeTrack,REVISION,RGBADepthPacking,RGBAFormat,RGFormat,Raycaster,RedFormat,Scene,
  ShaderChunk,Shape,ShapeGeometry,ShapeUtils,Skeleton,SkinnedMesh,Sphere,SpotLight,StaticDrawUsage,
  Texture,Source,Source as TextureSource,TorusGeometry,Uint16BufferAttribute,Uint8BufferAttribute,UniformsLib,
  UniformsUtils,UnsignedByteType,UnsignedIntType,VectorKeyframeTrack,WebGLRenderTarget,WebGLRenderer,
} from 'three'
export {mergeGeometries,mergeVertices,mergeAttributes,toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
