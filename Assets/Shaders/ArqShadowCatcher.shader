Shader "ARQ_AR/ShadowCatcher"
{
    Properties
    {
        _ShadowColor ("Color de Sombra", Color) = (0.05, 0.08, 0.12, 0.42)
        _EdgeFade ("Suavizado de Borde", Range(0.05, 0.5)) = 0.22
    }

    // Versión principal para Universal Render Pipeline (URP - plantilla estándar de Unity 6).
    // Si tu proyecto usa Built-in Render Pipeline, asigná el shader "ARQ_AR/ShadowCatcher_BuiltIn".
    SubShader
    {
        Tags
        {
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Transparent-100"
            "RenderType" = "Transparent"
            "IgnoreProjector" = "True"
        }

        Pass
        {
            Name "ShadowCatcherForward"
            Tags { "LightMode" = "UniversalForward" }

            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Back

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float2 uv : TEXCOORD1;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _ShadowColor;
                half _EdgeFade;
            CBUFFER_END

            Varyings vert(Attributes input)
            {
                Varyings output;
                VertexPositionInputs posInputs = GetVertexPositionInputs(input.positionOS.xyz);
                output.positionCS = posInputs.positionCS;
                output.positionWS = posInputs.positionWS;
                output.uv = input.uv;
                return output;
            }

            half4 frag(Varyings input) : SV_Target
            {
                float4 shadowCoord = TransformWorldToShadowCoord(input.positionWS);
                Light mainLight = GetMainLight(shadowCoord);
                half shadowAmount = 1.0 - mainLight.shadowAttenuation;

                // Desvanecimiento radial para evitar cortes visibles en los bordes del plano.
                float2 centered = input.uv * 2.0 - 1.0;
                float dist = length(centered);
                half edgeMask = 1.0 - smoothstep(1.0 - _EdgeFade, 1.0, dist);

                half alpha = saturate(shadowAmount * _ShadowColor.a * edgeMask);
                return half4(_ShadowColor.rgb, alpha);
            }
            ENDHLSL
        }
    }

    FallBack "ARQ_AR/ShadowCatcher_BuiltIn"
}
