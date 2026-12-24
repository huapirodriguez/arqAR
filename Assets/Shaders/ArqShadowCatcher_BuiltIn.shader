Shader "ARQ_AR/ShadowCatcher_BuiltIn"
{
    Properties
    {
        _ShadowColor ("Color de Sombra", Color) = (0.05, 0.08, 0.12, 0.42)
        _EdgeFade ("Suavizado de Borde", Range(0.05, 0.5)) = 0.22
    }

    // Variante compatible con Built-in Render Pipeline.
    SubShader
    {
        Tags
        {
            "Queue" = "Transparent-100"
            "RenderType" = "Transparent"
            "IgnoreProjector" = "True"
        }

        Pass
        {
            Name "ShadowCatcherBuiltIn"
            Tags { "LightMode" = "ForwardBase" }

            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Back

            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fwdbase

            #include "UnityCG.cginc"
            #include "AutoLight.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float2 uv : TEXCOORD0;
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float2 uv : TEXCOORD0;
                SHADOW_COORDS(1)
            };

            fixed4 _ShadowColor;
            fixed _EdgeFade;

            v2f vert(appdata v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = v.uv;
                TRANSFER_SHADOW(o);
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                fixed atten = SHADOW_ATTENUATION(i);
                fixed shadowAmount = 1.0 - atten;

                float2 centered = i.uv * 2.0 - 1.0;
                float dist = length(centered);
                fixed edgeMask = 1.0 - smoothstep(1.0 - _EdgeFade, 1.0, dist);

                fixed alpha = saturate(shadowAmount * _ShadowColor.a * edgeMask);
                return fixed4(_ShadowColor.rgb, alpha);
            }
            ENDCG
        }
    }

    FallBack Off
}
