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

        public void LoadBGMAsync(string filePath, Action onLoaded)
        {
            StartCoroutine(LoadAudioRoutine(filePath, clip => 
            {
                if (clip != null)
                {
                    BGMSource.clip = clip;
                }
                onLoaded?.Invoke();
            }));
        }

        public void PlayBGM(float targetVolume)
        {
            if (BGMSource.clip != null)
            {
                BGMSource.volume = targetVolume;
                BGMSource.Play();
            }
        }

        public void StopBGM()
        {
            if (BGMSource != null && BGMSource.isPlaying)
            {
                BGMSource.Stop();
            }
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

        private Coroutine _testPlayCoroutine;
        
        public void TestPlayAudio(string filePath, float targetVolume = 1f)
        {
            if (_testPlayCoroutine != null) StopCoroutine(_testPlayCoroutine);
            _testPlayCoroutine = StartCoroutine(TestPlayRoutine(filePath, targetVolume));
        }

        private IEnumerator TestPlayRoutine(string path, float targetVolume)
        {
            AudioClip testClip = null;
            yield return StartCoroutine(LoadAudioRoutine(path, clip => testClip = clip));
            
            if (testClip != null)
            {
                BGMSource.clip = testClip;
                BGMSource.volume = 0f; 
                BGMSource.Play();
                
                float timer = 0;
                while(timer < 1f)
                {
                    timer += Time.deltaTime;
                    BGMSource.volume = Mathf.Lerp(0f, targetVolume, timer);
                    yield return null;
                }
                BGMSource.volume = targetVolume;

                yield return new WaitForSeconds(8f);

                timer = 0;
                while(timer < 1f)
                {
                    timer += Time.deltaTime;
                    BGMSource.volume = Mathf.Lerp(targetVolume, 0f, timer);
                    yield return null;
                }
                BGMSource.volume = 0f;
                BGMSource.Stop();
            }
        }
    }
}
