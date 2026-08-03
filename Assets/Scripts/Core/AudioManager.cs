using System.Collections;
using UnityEngine;
using UnityEngine.Networking;
using System.IO;
using System;

namespace AuroraRhythm.Core
{
    public class AudioManager : MonoBehaviour
    {
        public static AudioManager Instance { get; private set; }

        public AudioSource BGMSource;
        public AudioSource SESource;

        private void Awake()
        {
            if (Instance == null)
            {
                Instance = this;
                DontDestroyOnLoad(gameObject);
                
                // Create AudioSources if they don't exist
                if (BGMSource == null) BGMSource = gameObject.AddComponent<AudioSource>();
                if (SESource == null) SESource = gameObject.AddComponent<AudioSource>();
            }
            else
            {
                Destroy(gameObject);
            }
        }

        public void LoadAndPlayBGM(string filePath)
        {
            StartCoroutine(LoadAudioRoutine(filePath, clip => 
            {
                if (clip != null)
                {
                    BGMSource.clip = clip;
                    BGMSource.Play();
                }
            }));
        }

        private IEnumerator LoadAudioRoutine(string path, Action<AudioClip> onLoaded)
        {
            if (!File.Exists(path))
            {
                Debug.LogError($"Audio file not found: {path}");
                onLoaded?.Invoke(null);
                yield break;
            }

            string uri = "file:///" + path.Replace("\\", "/");
            AudioType audioType = GetAudioType(path);

            using (UnityWebRequest www = UnityWebRequestMultimedia.GetAudioClip(uri, audioType))
            {
                yield return www.SendWebRequest();

                if (www.result == UnityWebRequest.Result.ConnectionError || www.result == UnityWebRequest.Result.ProtocolError)
                {
                    Debug.LogError($"Error loading audio: {www.error}");
                    onLoaded?.Invoke(null);
                }
                else
                {
                    AudioClip clip = DownloadHandlerAudioClip.GetContent(www);
                    onLoaded?.Invoke(clip);
                }
            }
        }

        private AudioType GetAudioType(string path)
        {
            string ext = Path.GetExtension(path).ToLower();
            switch (ext)
            {
                case ".mp3": return AudioType.MPEG;
                case ".wav": return AudioType.WAV;
                case ".ogg": return AudioType.OGGVORBIS;
                default: return AudioType.UNKNOWN;
            }
        }
    }
}
