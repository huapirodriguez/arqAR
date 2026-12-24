using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace ArqAr
{
    [Serializable]
    public class ArqProjectEntry
    {
        public string name;
        public string url;
        public float scale = 1.0f;
        public string localCachePath;
        public string lastOpenedIso;
    }

    [Serializable]
    internal class ArqProjectIndex
    {
        public List<ArqProjectEntry> projects = new List<ArqProjectEntry>();
    }

    /// <summary>
    /// Administra el historial local de hasta 25 obras en projects_index.json
    /// para abrir proyectos cacheados en lotes sin señal de datos.
    /// </summary>
    public class ArqProjectLibrary : MonoBehaviour
    {
        public const int MaxEntries = 25;
        private const string IndexFileName = "projects_index.json";

        private readonly List<ArqProjectEntry> _entries = new List<ArqProjectEntry>();
        private string _indexFilePath;

        public IReadOnlyList<ArqProjectEntry> Entries => _entries;

        public event Action OnLibraryUpdated;

        private void Awake()
        {
            _indexFilePath = Path.Combine(Application.persistentDataPath, IndexFileName);
            LoadIndex();
        }

        public void LoadIndex()
        {
            _entries.Clear();

            if (string.IsNullOrEmpty(_indexFilePath))
            {
                _indexFilePath = Path.Combine(Application.persistentDataPath, IndexFileName);
            }

            if (!File.Exists(_indexFilePath))
            {
                OnLibraryUpdated?.Invoke();
                return;
            }

            try
            {
                string json = File.ReadAllText(_indexFilePath);
                ArqProjectIndex wrapper = JsonUtility.FromJson<ArqProjectIndex>(json);
                if (wrapper != null && wrapper.projects != null)
                {
                    for (int i = 0; i < wrapper.projects.Count && i < MaxEntries; i++)
                    {
                        ArqProjectEntry item = wrapper.projects[i];
                        if (item != null && !string.IsNullOrWhiteSpace(item.url))
                        {
                            _entries.Add(item);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[ARQ·AR Library] No se pudo leer {IndexFileName}: {ex.Message}");
            }

            OnLibraryUpdated?.Invoke();
        }

        public void SaveOrUpdateProject(string name, string url, float scale, string localCachePath)
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                return;
            }

            string trimmedUrl = url.Trim();
            string safeName = string.IsNullOrWhiteSpace(name) ? "Obra sin nombre" : name.Trim();

            _entries.RemoveAll(e => string.Equals(e.url, trimmedUrl, StringComparison.OrdinalIgnoreCase));

            var entry = new ArqProjectEntry
            {
                name = safeName,
                url = trimmedUrl,
                scale = Mathf.Clamp(scale, 0.01f, 10f),
                localCachePath = localCachePath ?? string.Empty,
                lastOpenedIso = DateTime.UtcNow.ToString("o")
            };

            _entries.Insert(0, entry);

            if (_entries.Count > MaxEntries)
            {
                _entries.RemoveRange(MaxEntries, _entries.Count - MaxEntries);
            }

            PersistIndex();
            OnLibraryUpdated?.Invoke();
        }

        public ArqProjectEntry FindByUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                return null;
            }

            string trimmedUrl = url.Trim();
            return _entries.Find(e => string.Equals(e.url, trimmedUrl, StringComparison.OrdinalIgnoreCase));
        }

        public void RemoveProject(string url)
        {
            int removed = _entries.RemoveAll(e => string.Equals(e.url, url, StringComparison.OrdinalIgnoreCase));
            if (removed > 0)
            {
                PersistIndex();
                OnLibraryUpdated?.Invoke();
            }
        }

        public void ClearAll()
        {
            _entries.Clear();
            PersistIndex();
            OnLibraryUpdated?.Invoke();
        }

        private void PersistIndex()
        {
            try
            {
                var wrapper = new ArqProjectIndex
                {
                    projects = new List<ArqProjectEntry>(_entries)
                };
                string json = JsonUtility.ToJson(wrapper, true);
                File.WriteAllText(_indexFilePath, json);
            }
            catch (Exception ex)
            {
                Debug.LogError($"[ARQ·AR Library] Error guardando {IndexFileName}: {ex.Message}");
            }
        }
    }
}
