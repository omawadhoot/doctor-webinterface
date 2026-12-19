import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc,
  deleteDoc,
  onSnapshot, 
  updateDoc, 
  addDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// Check if we have Firebase config in environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const isFirebaseConfigured = 
  firebaseConfig.apiKey && 
  firebaseConfig.apiKey !== 'YOUR_API_KEY' &&
  firebaseConfig.projectId;

let app;
let firestoreDb;
let firestorage;
let usingMock = true;

// A tiny valid 1-second base64 WAV sound file to mock patient voice messages
const MOCK_AUDIO_BASE64 = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    firestoreDb = getFirestore(app);
    firestorage = getStorage(app);
    usingMock = false;
    console.log("🔥 Firebase initialized successfully.");
  } catch (error) {
    console.warn("⚠️ Firebase configuration error, falling back to Local Storage Mock.", error);
    usingMock = true;
  }
} else {
  console.log("ℹ️ No Firebase credentials found. Running in Local Storage Mock mode.");
  usingMock = true;
}

// ==========================================
// LOCAL STORAGE MOCK DATABASE IMPLEMENTATION
// ==========================================
const LOCAL_STORAGE_KEY = 'mr_teleconsult_annotations';
const mockListeners = new Set();

const LIVER_CONTOUR = [66.92,-1.237,68.971,65.451,0.438,70.549,65.124,4.139,71.361,61.966,3.541,73.301,60.037,4.936,74.454,56.959,4.29,75.724,54.495,2.346,76.041,53.039,-0.13,75.464,53.992,-2.119,74.433,52.306,-4.608,73.431,53.546,-6.684,72.17,57.818,-7.793,70.858,59.163,-9.764,69.56,61.904,-8.427,69.317,64.333,-6.824,68.845,66.419,-4.982,68.137,66.92,-1.237,68.971];
const STOMACH_CONTOUR = [11.409,12.341,18.153,10.201,12.355,18.442,8.581,14.562,22.165,6.961,15.38,22.839,5.163,16.502,23.114,2.737,15.645,21.608,0.723,14.655,18.331,0.723,14.655,18.331,0.723,14.655,18.331,-6.893,5.397,18.179,-4.902,1.672,17.776,-4.902,1.672,17.776,5.723,12.84,18.564,8.766,12.405,18.567,8.766,12.405,18.567,10.201,12.355,18.442,11.409,12.341,18.153];
const TUMOR_CONTOUR = [2.925,-0.63,4.342,2.863,-0.374,4.265,2.796,-0.183,4.454,2.79,-0.176,4.446,2.617,-0.11,4.368,2.592,-0.112,4.368,2.452,-0.157,4.352,2.263,-0.306,4.331,2.253,-0.331,4.335,2.245,-0.375,4.402,2.301,-0.649,4.385,2.345,-0.777,4.422,2.441,-0.912,4.454,2.463,-0.92,4.464,2.8,-0.919,4.191,2.837,-0.904,4.189,2.837,-0.904,4.189,2.914,-0.691,4.319,2.925,-0.63,4.342];

const LIVER_FACES = [4755,4756,4758,4759,4764,4766,4767,4768,4769,4770,4771,4772,4773,4774,4775,4777,4800,4801,4802,4815,4816,4827,4828,4991,5001,5006,5015,5016,5017,5018,5019,5020,5021,5024,5025,5027,5039,5048,5050,5051,5052,5053,5054,5055,5056,5057,5058,5059,5060,5061,5062,5063,5064,5065,5066,5067,5068,5069,5070,5072,5073,5074,5077,5081];
const STOMACH_FACES = [881,882,887,888,951,952,953,954,955,956,957,958,959,960,961,962,1031,1032,1033,1035,1036,1037,1038,1039,1040,1041,1042,1043,1044,1045,1046,1047,1048,1049,1050,1051,1052,1053,1054,1057,1060,1061,1062,1063,1065,1066,1067,1068,1069,1070,1079,1080,1081,1082,1083,1084,1085,1086,1087,1088,1089,1090,1091,1092,1093,1094,1095,1096,1097,1099,1100,1101,1102,1103,1104,1105,1106,1107,1108,1109,1110,1111,1113,1114,1115,1116,1119,1127,1128,1129,1130,1142,1143,1160,1161,1163,1247,1253,5136,5177,5180,5181,5184,5186];
const TUMOR_FACES = [239,240,241,242,252,253,254,255,256,257,258,259,260,261,262,264,265,269,270,271,272,273,274,285,286,288,291,292,1568,1569,1570,1571,1572,1581,1582,1583,1584,1782,1783,1784,1785,1786,1788,1790,1791,1792,1795,1801,1802,1805,1806,1808,1811,1812,1813,1814,1815,1816,1817,1818,1819,1821,1822,1829,1831,1832,1833,1836,1837,1838,1839,1840,1841,1842,1843,1844,1845,1846,1847,1848,1849,1850,1851,1852,1853,1854,1855,1856,1857,1858,1859,1860,1861,1862,1863,1864,1865,1866,1867,1868,1869,1870,1871,1872,1873,1874,1875,1876,1877,1878,1879,1880,1881,1882,1883,1884,1885,1886,1887,1888,1889,1890,1891,1892,1893,1894,1895,1896,1897,1898,1899,1900,1901,1902,1903,1904,1905,1906,1907,1908,1909,1910,1911,1912,1913,1914,1915,1916,1917,1918,1919,1920,1921,1922,1923,1924,1925,1926,1927,1928,1929,1930,1931,1932,1933,1934,1935,1936,1937,1938,1939,1940,1941,1942,1943,1944,1945,1946,1947,1948,1949,1950,1951,1952,1953,1954,1955,1956,1957,1958,1959,1960,1961,1962,1963,1964,1967,1968,1969,1970,1971,1972,1973,1974,1975,1976,1977,1979,1980,1981,1983,1984,1985,1986,1987,1988,1989,1991,1992,1993,2109,2112,2113,2114,2115,2116,2117,2118,2119,2122,2123,2124,2125,2126,2127,2128,2129,2130,2131,2132,2133,2134,2135,2136,2137,2138,2139,2140,2141,2142,2143,2144,2145,2146,2147,2148,2149,2150,2151,2152,2153,2154,2155,2156,2157,2158,2159,2160,2161,2162,2163,2164,2165,2166,2167,2168,2169,2170,2171,2172,2173,2174,2175,2176,2177,2178,2179,2180,2181,2182,2183,2184,2185,2186,2187,2188,2189,2190,2191,2192,2193,2194,2195,2196,2197,2198,2199,2200,2201,2202,2203,2204,2205,2206,2207,2208,2209,2210,2211,2212,2213,2214,2215,2216,2217,2218,2219,2220,2221,2222,2223,2224,2225,2226,2227,2228,2229,2230,2231,2232,2233,2234,2235,2236,2237,2238,2239,2240,2241,2242,2243,2244,2245,2246,2247,2248,2249,2250,2251,2252,2253,2254,2255,2256,2257,2258,2259,2260,2261,2262,2263,2264,2265,2266,2267,2268,2269,2270,2271,2272,2273,2274,2275,2276,2277,2278,2280,2282,2283,2284,2300,2301,2429,2431,2436,2437,2440,2441,2442,2443,2445,2446,2447,2448,2449,2450,2451,2452,2453,2454,2455,2456,2459,2461,2463,2464,2466,2467,2468,2469,2470,2471,2472,2473,2474,2475,2476,2477,2478,2479,2480,2481,2482,2483,2484,2485,2486,2487,2488,2489,2490,2491,2492,2493,2494,2495,2496,2497,2498,2499,2500,2501,2502,2503,2504,2505,2506,2507,2508,2509,2510,2511,2512,2513,2514,2515,2516,2517,2518,2519,2520,2521,2522,2523,2524,2525,2526,2527,2528,2529,2530,2531,2532,2533,2534,2535,2536,2537,2538,2539,2540,2541,2542,2543,2544,2545,2546,2547,2548,2549,2550,2551,2552,2553,2554,2555,2556,2557,2558,2559,2561,2562,2563,2564,2565,2566,2567,2568,2569,2570,2571,2572,2573,2574,2575,2576,2577,2578,2579,2580,2581,2582,2583,2584,2585,2586,2587,2588,2589,2590,2591,2592,2593,2594,2595,2596,2597,2598,2599,2600,2601,2602,2603,2604,2626,2627,2628,2794,2795,2840,2841,2842,2843,2846,2847,2848,2849,2850,2851,2852,2853,2854,2855,2856,2857,2858,2859,2860,2861,2862,2863,2864,2865,2866,2867,2868,2869,2870,2871,2872,2873,2874,2875,2876,2877,2878,2879,2880,2881,2882,2883,2884,2885,2886,2887,2888,2889,2890,2891,2892,2893,2894,2895,2896,2897,2898,2899,2900,2901,2902,2903,2904,2905,2906,2907,2908,2909,2910,2911,2912,2913,2914,2915,2916,2917,2918,2919,2920,2921,2922,2923,2924,2925,2926,2927,2928,2929,2930,2931,2932,2933,2934,2935,2936,2937,2938,2939,2940,2941,2942,2943,2944,2945,2946,2947,2948,2949,2950,2951,2952,2953,2954,2955,2956,2957,2958,2959,2960,2961,2962,2963,2964,2965,2966,2967,2968,2970,2971,2972,2973,2974,2975,2976,2977,2978,2979,2980,2981,2982,2983,2984,2985,2986,2987,2988,2989,2990,2991,2992,2993,2994,2995,2996,2997,2998,2999,3000,3001,3002,3003,3004,3005,3006,3007,3008,3009,3010,3011,3012,3013,3014,3015,3016,3017,3018,3019,3020,3021,3022,3023,3024,3025,3026,3027,3028,3029,3030,3031,3032,3033,3034,3035,3036,3037,3038,3039,3040,3041,3042,3043,3044,3045,3046,3047,3048,3049,3050,3051,3052,3053,3054,3055,3056,3057,3058,3059,3060,3061,3062,3063,3064,3065,3066,3067,3068,3069,3070,3071,3072,3073,3074,3075,3076,3077,3078,3079,3080,3081,3082,3083,3084,3085,3086,3087,3088,3089,3090,3091,3092,3093,3094,3095,3096,3097,3098,3099,3100,3101,3102,3103,3104,3105,3106,3107,3108,3109,3110,3111,3112,3113,3114,3115,3116,3117,3118,3119,3120,3121,3122,3123,3124,3125,3126,3127,3128,3129,3130,3131,3132,3133,3134,3135,3136,3137,3138,3139,3140,3141,3142,3143,3144,3145,3146,3147,3148,3149,3150,3151,3152,3153,3154,3155,3156,3157,3158,3159,3160,3161,3162,3163,3164,3165,3166,3167,3168,3169,3170,3171,3172,3173,3174,3175,3176,3177,3178,3179,3180,3181,3182,3183,3184,3185,3186,3187,3188,3189,3190,3191,3192,3193,3194,3195,3196,3197,3198,3199,3200,3201,3202,3203,3204,3205,3206,3207,3208,3209,3210,3211,3212,3213,3214,3215,3216,3217,3218,3219,3220,3221,3222,3223,3224,3225,3226,3227,3228,3229,3230,3231,3232,3233,3234,3235,3236,3237,3238,3239,3240,3241,3242,3243,3244,3245,3246,3247,3248,3249,3250,3251,3252,3253,3254,3255,3256,3257,3258,3259,3260,3261,3262,3263,3264,3265,3266,3267,3268,3269,3270,3271,3272,3273,3274,3275,3276,3277,3278,3279,3280,3281,3282,3283,3284,3285,3286,3287,3288,3289,3290,3291,3292,3293,3294,3295,3296,3297,3298,3299,3300,3301,3302,3303,3304,3305,3306,3307,3308,3309,3310,3311,3312,3313,3314,3315,3316,3317,3318,3319,3320,3321,3322,3323,3324,3325,3326,3327,3328,3329,3330,3331,3332,3333,3334,3335,3336,3337,3338,3339,3340,3341,3342,3343,3344,3345,3346,3347,3348,3349,3350,3351,3352,3353,3354,3355,3356,3357,3358,3359,3360,3361,3362,3363,3364,3365,3366,3367,3368,3369,3370,3371,3372,3373,3374,3375,3376,3377,3378,3379,3380,3381,3382,3383,3384,3385,3386,3387,3388,3389,3390,3391,3392,3393,3394,3395,3396,3397,3398,3399,3400,3401,3402,3403,3404,3405,3406,3407,3408,3409,3410,3411,3412,3413,3414,3415,3416,3417,3418,3419,3420,3421,3422,3423,3424,3425,3426,3427,3428,3429,3430,3431,3432,3433,3434,3435,3436,3437,3438,3439,3440,3441,3442,3443,3444,3445,3446,3447,3448,3449,3450,3451,3452,3453,3454,3455,3456,3457,3458,3459,3460,3461,3462,3463,3464,3465,3466,3467,3468,3469,3470,3471,3472,3473,3474,3475,3476,3477,3478,3479,3480,3481,3482,3483,3484,3485,3486,3487,3488,3489,3490,3491,3492,3493,3494,3495,3496,3497,3498,3499,3500,3501,3502,3503,3504,3505,3506,3507,3508,3509,3510,3511,3512,3513,3514,3515,3516,3517,3518,3519,3520,3521,3522,3523,3524,3525,3526,3527,3528,3529,3530,3531,3532,3533,3534,3535,3536,3537,3538,3539,3540,3541,3542,3543,3544,3545,3546,3547,3548,3549,3550,3551,3552,3553,3554,3555,3556,3557,3558,3559,3560,3561,3562,3563,3564,3565,3566,3567,3568,3569,3570,3571,3572,3573,3574,3575,3576,3577,3578,3579,3580,3581,3582,3583,3584,3585,3586,3587,3588,3589,3590,3591,3592,3593,3594,3595,3596,3597,3598,3599,3600,3601,3602,3603,3604,3605,3606,3607,3608,3609,3610,3611,3612,3613,3614,3615,3616,3617,3618,3619,3620,3621,3622,3623,3624,3625,3626,3627,3628,3629,3630,3631,3632,3633,3634,3635,3636,3637,3638,3639,3640,3641,3642,3643,3644,3645,3646,3724,3725,3726,3727,3734,3735,3736,3737,3743,3745,3746,3747,3748,3749,3750,3751,3752,3753,3754,3755,3756,3757,3758,3759,3760,3761,3762,3763,3764,3765,3766,3767,3768,3769,3770,3771,3772,3773,3774,3775,3776,3777,3778,3779,3780,3781,3782,3783,3784,3785,3786,3787,3788,3789,3790,3791,3792,3793,3794,3795,3796,3797,3798,3799,3800,3801,3802,3803,3804,3805,3806,3807,3808,3809,3810,3811,3812,3813,3814,3815,3816,3817,3818,3819,3820,3821,3822,3823,3824,3825,3826,3827,3828,3829,3830,3831,3832,3833,3834,3835,3836,3837,3838,3839,3840,3841,3842,3843,3844,3845,3846,3847,3848,3849,3850,3851,3852,3853,3854,3855,3856,3857,3858,3859,3860,3861,3862,3863,3864,3865,3866,3867,3868,3869,3870,3871,3872,3873,3874,3875,3876,3877,3878,3879,3880,3881,3882,3883,3884,3885,3886,3887,3888,3889,3890,3891,3892,3893,3894,3895,3896,3897,3898,3899,3900,3901,3902,3903,3904,3905,3906,3907,3908,3909,3910,3911,3912,3913,3914,3915,3916,3917,3918,3919,3920,3921,3922,3923,3924,3925,3926,3927,3928,3929,3930,3931,3932,3933,3934,3935,3936,3937,3938,3939,3940,3941,3942,3943,3944,3945,3946,3947,3949,3950,3951,3952,3953,3954,3955,3956,3957,3958,3959,3961,3963,3964,3965,3966,3967,3968,3969,3970,3971,3972];

const initialMockData = [
  {
    interaction_id: "patient-case-101",
    patientId: "Robert Vance (Case #101)",
    mesh_reference: "AbdominalRoot.glb",
    componentId: "liver",  // exact GLTF node name from AbdominalRoot.glb
    contourPoints: LIVER_CONTOUR,
    faceIndices: LIVER_FACES,
    markType: "Pain",
    noteText: "Doctor, I've been experiencing a sharp, localized pain under my right rib cage whenever I take a deep breath or turn to the side. Is this related to the liver inflammation from my ultrasound?",
    audioUrl: "https://actions.google.com/sounds/v1/human_voices/man_coughing.ogg",
    doctorReply: "Hello Robert, right upper quadrant discomfort on deep inspiration can indicate focal hepatic capsule stretching or localized inflammation. Please continue your prescribed anti-inflammatory regimen and report any jaundice or fever.",
    doctorAudioUrl: "",
    timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
    status: "pending"
  },
  {
    interaction_id: "patient-case-102",
    patientId: "Eleanor Vance (Case #102)",
    mesh_reference: "AbdominalRoot.glb",
    componentId: "stomach",  // exact GLTF node name from AbdominalRoot.glb
    contourPoints: STOMACH_CONTOUR,
    faceIndices: STOMACH_FACES,
    markType: "Note",
    noteText: "Hello Dr. Sterling, I have persistent burning discomfort in my epigastric stomach region about 30 minutes after meals. Could this be post-surgical acid reflux or a stomach lining ulcer?",
    audioUrl: "https://actions.google.com/sounds/v1/human_voices/woman_coughing.ogg",
    doctorReply: "Hi Eleanor, burning epigastric pain following food intake often points to gastric mucosal irritation or acid reflux. I recommend starting an H2 blocker before dinner and keeping a food diary until our next review.",
    doctorAudioUrl: "",
    timestamp: new Date(Date.now() - 3600000 * 6).toISOString(),
    status: "answered"
  },
  {
    interaction_id: "patient-case-103",
    patientId: "Robert Vance (Case #101)",
    mesh_reference: "AbdominalRoot.glb",
    componentId: "hepatictumor",  // exact GLTF node name from AbdominalRoot.glb
    contourPoints: TUMOR_CONTOUR,
    faceIndices: TUMOR_FACES,
    markType: "Margin",
    noteText: "Doctor, the scan showed a mass near my hepatic region. I am concerned about the tumor that was detected in my last MRI. Can you explain the extent of it?",
    audioUrl: "https://actions.google.com/sounds/v1/human_voices/man_coughing.ogg",
    doctorReply: "",
    doctorAudioUrl: "",
    timestamp: new Date(Date.now() - 3600000 * 1).toISOString(),
    status: "pending"
  }
];

// Initialize local storage with default static patient cases
const getStoredData = () => {
  const data = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (!data) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialMockData));
    return initialMockData;
  }
  try {
    const parsed = JSON.parse(data);
    // Refresh to latest static cases if old tickets exist or faceIndices is missing
    const needsRefresh = 
      parsed.some(item => item.interaction_id.startsWith('ticket-')) ||
      !parsed.some(item => item.interaction_id === 'patient-case-103') ||
      !parsed.some(item => item.faceIndices && item.faceIndices.length > 0) ||
      parsed.some(item => item.interaction_id === 'patient-case-101' && (!item.faceIndices || item.faceIndices.length === 0)) ||
      parsed.some(item => item.componentId === 'Liver' || item.componentId === 'Stomach');
    if (needsRefresh) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialMockData));
      return initialMockData;
    }
    return parsed;
  } catch (e) {
    return initialMockData;
  }
};

const saveStoredData = (data) => {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  // Notify listeners
  mockListeners.forEach(listener => listener(data));
};

// Mock Functions matching Firebase Signature
const mockFirestore = {
  collection: (path) => ({ path }),
  doc: (path, id) => ({ path, id }),
  
  onSnapshot: (ref, callback) => {
    // Immediate invoke
    const currentData = getStoredData();
    const docs = currentData.map(docData => ({
      id: docData.interaction_id,
      data: () => docData
    }));
    callback({ docs });
    
    // Add to active listeners
    const listener = (newData) => {
      const docs = newData.map(docData => ({
        id: docData.interaction_id,
        data: () => docData
      }));
      callback({ docs });
    };
    mockListeners.add(listener);
    
    // Unsubscribe function
    return () => {
      mockListeners.delete(listener);
    };
  },
  
  addDoc: async (colRef, data) => {
    const currentData = getStoredData();
    const newDoc = {
      interaction_id: Math.random().toString(36).substr(2, 9),
      mesh_reference: "anatomy_mesh.fbx",
      coordinates: { x: 0, y: 0, z: 0 },
      audioUrl: "",
      doctorReply: "",
      doctorAudioUrl: "",
      timestamp: new Date().toISOString(),
      status: "pending",
      ...data
    };
    currentData.push(newDoc);
    saveStoredData(currentData);
    return { id: newDoc.interaction_id };
  },
  
  updateDoc: async (docRef, updateFields) => {
    const currentData = getStoredData();
    const docId = docRef.id;
    const index = currentData.findIndex(d => d.interaction_id === docId);
    if (index !== -1) {
      currentData[index] = { ...currentData[index], ...updateFields };
      saveStoredData(currentData);
    }
  },
  
  deleteDoc: async (docRef) => {
    const currentData = getStoredData();
    const docId = docRef.id;
    const filtered = currentData.filter(d => d.interaction_id !== docId);
    saveStoredData(filtered);
  }
};

// Export active interface based on mode
export const db = usingMock ? null : firestoreDb;
export const storage = usingMock ? null : firestorage;
export const isMock = usingMock;

// Unified Wrapper Functions for simplicity and resilience
export const subscribeToAnnotations = (callback) => {
  if (usingMock) {
    return mockFirestore.onSnapshot(null, callback);
  } else {
    const colRef = collection(firestoreDb, 'annotations');
    return onSnapshot(colRef, callback);
  }
};

export const updateAnnotation = async (id, fields) => {
  if (usingMock) {
    const docRef = mockFirestore.doc('annotations', id);
    return mockFirestore.updateDoc(docRef, fields);
  } else {
    const docRef = doc(firestoreDb, 'annotations', id);
    return updateDoc(docRef, fields);
  }
};

export const deleteAnnotation = async (id) => {
  if (usingMock) {
    const docRef = mockFirestore.doc('annotations', id);
    return mockFirestore.deleteDoc(docRef);
  } else {
    const docRef = doc(firestoreDb, 'annotations', id);
    return deleteDoc(docRef);
  }
};

export const resetDoctorResponse = async (id) => {
  if (usingMock) {
    const currentData = getStoredData();
    const ticket = currentData.find(d => d.interaction_id === id);
    if (ticket && (ticket.patientId === "Doctor Directive" || ticket.patientId === "Doctor Clinical Directive")) {
      return deleteAnnotation(id);
    } else {
      return updateAnnotation(id, {
        doctorReply: "",
        doctorAudioUrl: "",
        doctorContourPoints: null,
        doctorFaceIndices: null,
        doctorParts: null,
        status: "pending"
      });
    }
  } else {
    const docRef = doc(firestoreDb, 'annotations', id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data.patientId === "Doctor Directive" || data.patientId === "Doctor Clinical Directive") {
        return deleteDoc(docRef);
      } else {
        return updateDoc(docRef, {
          doctorReply: "",
          doctorAudioUrl: "",
          doctorContourPoints: null,
          doctorFaceIndices: null,
          doctorParts: null,
          status: "pending"
        });
      }
    }
  }
};

export const createAnnotation = async (data) => {
  if (usingMock) {
    return mockFirestore.addDoc(null, data);
  } else {
    const colRef = collection(firestoreDb, 'annotations');
    return addDoc(colRef, {
      ...data,
      timestamp: new Date().toISOString()
    });
  }
};

export const uploadAudioClip = async (blob, patientOrDoctor = 'doctor') => {
  if (usingMock) {
    // In mock, convert file to temporary URL or standard Blob URL
    // Native Blob URLs remain valid for the current document session
    const blobUrl = URL.createObjectURL(blob);
    return blobUrl;
  } else {
    const fileName = `${patientOrDoctor}_replies/${Date.now()}.webm`;
    const storageRef = ref(firestorage, fileName);
    await uploadBytes(storageRef, blob);
    return getDownloadURL(storageRef);
  }
};
