using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace ArqAr
{
    /// <summary>
    /// Gestiona variantes de proyecto y visibilidad de capas arquitectónicas
    /// (techos, muebles, estructura) tanto por referencias directas como por detección
    /// automática de nombres al importar modelos .GLB.
    /// </summary>
    public class ArqModelLayers : MonoBehaviour
    {
        [Header("Referencias opcionales asignadas en escena")]
        [SerializeField] private List<GameObject> variants = new List<GameObject>();
        [SerializeField] private List<GameObject> roofObjects = new List<GameObject>();
        [SerializeField] private List<GameObject> furnitureObjects = new List<GameObject>();
        [SerializeField] private List<GameObject> structureObjects = new List<GameObject>();

        [Header("UI opcional")]
        [SerializeField] private Text roofButtonLabel;
        [SerializeField] private Text furnitureButtonLabel;
        [SerializeField] private Text structureButtonLabel;
        [SerializeField] private Text variantButtonLabel;

        [Header("Palabras clave para modelos .GLB")]
        [SerializeField] private string[] roofKeywords = { "techo", "roof", "cubierta", "losa_techo", "teja" };
        [SerializeField] private string[] furnitureKeywords = { "mueble", "furniture", "mobiliario", "sofa", "cama", "mesa", "silla" };
        [SerializeField] private string[] structureKeywords = { "estructura", "structure", "columna", "viga", "muro", "pared", "losa", "foundation" };
        [SerializeField] private string[] variantPrefixes = { "variante_", "variant_", "opcion_" };

        public bool RoofVisible { get; private set; } = true;
        public bool FurnitureVisible { get; private set; } = true;
        public bool StructureVisible { get; private set; } = true;
        public int ActiveVariantIndex { get; private set; } = 0;

        private readonly List<GameObject> _detectedRoofs = new List<GameObject>();
        private readonly List<GameObject> _detectedFurniture = new List<GameObject>();
        private readonly List<GameObject> _detectedStructure = new List<GameObject>();
        private readonly List<GameObject> _detectedVariants = new List<GameObject>();

        private void Start()
        {
            ApplyAllLayerStates();
            UpdateLabels();
        }

        /// <summary>
        /// Escanea un modelo .GLB recién importado para clasificar automáticamente capas y variantes.
        /// </summary>
        public void BindModelRoot(GameObject modelRoot)
        {
            _detectedRoofs.Clear();
            _detectedFurniture.Clear();
            _detectedStructure.Clear();
            _detectedVariants.Clear();

            if (modelRoot != null)
            {
                Transform[] transforms = modelRoot.GetComponentsInChildren<Transform>(true);
                for (int i = 0; i < transforms.Length; i++)
                {
                    Transform t = transforms[i];
                    if (t == modelRoot.transform)
                    {
                        continue;
                    }

                    string lowerName = t.name.ToLowerInvariant();

                    if (StartsWithAny(lowerName, variantPrefixes))
                    {
                        _detectedVariants.Add(t.gameObject);
                    }
                    else if (ContainsAny(lowerName, roofKeywords))
                    {
                        _detectedRoofs.Add(t.gameObject);
                    }
                    else if (ContainsAny(lowerName, furnitureKeywords))
                    {
                        _detectedFurniture.Add(t.gameObject);
                    }
                    else if (ContainsAny(lowerName, structureKeywords))
                    {
                        _detectedStructure.Add(t.gameObject);
                    }
                }
            }

            ActiveVariantIndex = 0;
            ApplyAllLayerStates();
            UpdateLabels();
        }

        public void ToggleRoof()
        {
            SetRoofVisible(!RoofVisible);
        }

        public void SetRoofVisible(bool visible)
        {
            RoofVisible = visible;
            SetGroupActive(roofObjects, visible);
            SetGroupActive(_detectedRoofs, visible);
            UpdateLabels();
        }

        public void ToggleFurniture()
        {
            SetFurnitureVisible(!FurnitureVisible);
        }

        public void SetFurnitureVisible(bool visible)
        {
            FurnitureVisible = visible;
            SetGroupActive(furnitureObjects, visible);
            SetGroupActive(_detectedFurniture, visible);
            UpdateLabels();
        }

        public void ToggleStructure()
        {
            SetStructureVisible(!StructureVisible);
        }

        public void SetStructureVisible(bool visible)
        {
            StructureVisible = visible;
            SetGroupActive(structureObjects, visible);
            SetGroupActive(_detectedStructure, visible);
            UpdateLabels();
        }

        public void NextVariant()
        {
            List<GameObject> activeList = GetActiveVariantsList();
            if (activeList.Count == 0)
            {
                return;
            }

            SelectVariant((ActiveVariantIndex + 1) % activeList.Count);
        }

        public void SelectVariant(int index)
        {
            List<GameObject> activeList = GetActiveVariantsList();
            if (activeList.Count == 0)
            {
                return;
            }

            ActiveVariantIndex = Mathf.Clamp(index, 0, activeList.Count - 1);
            for (int i = 0; i < activeList.Count; i++)
            {
                if (activeList[i] != null)
                {
                    activeList[i].SetActive(i == ActiveVariantIndex);
                }
            }

            UpdateLabels();
        }

        private List<GameObject> GetActiveVariantsList()
        {
            return _detectedVariants.Count > 0 ? _detectedVariants : variants;
        }

        private void ApplyAllLayerStates()
        {
            SetGroupActive(roofObjects, RoofVisible);
            SetGroupActive(_detectedRoofs, RoofVisible);
            SetGroupActive(furnitureObjects, FurnitureVisible);
            SetGroupActive(_detectedFurniture, FurnitureVisible);
            SetGroupActive(structureObjects, StructureVisible);
            SetGroupActive(_detectedStructure, StructureVisible);

            List<GameObject> activeVariants = GetActiveVariantsList();
            if (activeVariants.Count > 0)
            {
                SelectVariant(ActiveVariantIndex);
            }
        }

        private void UpdateLabels()
        {
            if (roofButtonLabel != null)
            {
                roofButtonLabel.text = RoofVisible ? "Techo: ON" : "Techo: OFF";
            }
            if (furnitureButtonLabel != null)
            {
                furnitureButtonLabel.text = FurnitureVisible ? "Muebles: ON" : "Muebles: OFF";
            }
            if (structureButtonLabel != null)
            {
                structureButtonLabel.text = StructureVisible ? "Estructura: ON" : "Estructura: OFF";
            }
            if (variantButtonLabel != null)
            {
                List<GameObject> activeVariants = GetActiveVariantsList();
                variantButtonLabel.text = activeVariants.Count > 0
                    ? $"Variante {ActiveVariantIndex + 1}/{activeVariants.Count}"
                    : "Variante única";
            }
        }

        private static void SetGroupActive(List<GameObject> items, bool active)
        {
            if (items == null) return;
            for (int i = 0; i < items.Count; i++)
            {
                if (items[i] != null)
                {
                    items[i].SetActive(active);
                }
            }
        }

        private static bool ContainsAny(string text, string[] keywords)
        {
            for (int i = 0; i < keywords.Length; i++)
            {
                if (!string.IsNullOrEmpty(keywords[i]) && text.Contains(keywords[i]))
                {
                    return true;
                }
            }
            return false;
        }

        private static bool StartsWithAny(string text, string[] prefixes)
        {
            for (int i = 0; i < prefixes.Length; i++)
            {
                if (!string.IsNullOrEmpty(prefixes[i]) && text.StartsWith(prefixes[i], StringComparison.Ordinal))
                {
                    return true;
                }
            }
            return false;
        }
    }
}
