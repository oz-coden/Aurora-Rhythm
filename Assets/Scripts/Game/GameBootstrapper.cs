using UnityEngine;
using AuroraRhythm.Models;
using AuroraRhythm.Core;
using System.IO;

namespace AuroraRhythm.Game
{
    public class GameBootstrapper : MonoBehaviour
    {
        private void Start()
        {
            if (GameContext.SelectedChart == null)
            {
                Debug.LogError("No chart selected. Returning to Main Menu...");
                UnityEngine.SceneManagement.SceneManager.LoadScene(System.IO.Path.GetFileNameWithoutExtension(SceneName.Scenes.MainMenu));
                return;
            }

            var selected = GameContext.SelectedChart;
            if (!File.Exists(selected.chartPath))
            {
                Debug.LogError("Chart file not found: " + selected.chartPath);
                return;
            }

            // 1. Parse JSON
            string json = File.Exists(selected.chartPath) ? File.ReadAllText(selected.chartPath) : null;
            if (json == null) return;
            
            ChartData chartData = JsonUtility.FromJson<ChartData>(json);

            // 1.5 Setup Visuals
            if (gameObject.GetComponent<LaneVisualizer>() == null)
            {
                gameObject.AddComponent<LaneVisualizer>();
            }

            if (gameObject.GetComponent<ScoreUIManager>() == null)
            {
                gameObject.AddComponent<ScoreUIManager>();
            }

            if (gameObject.GetComponent<ResultUIManager>() == null)
            {
                gameObject.AddComponent<ResultUIManager>();
            }

            // 2. Initialize Managers
            if (JudgementManager.Instance != null)
            {
                int totalJudgements = 0;
                foreach (var note in chartData.notes)
                {
                    if (note.GetNoteType() == NoteType.Long)
                    {
                        totalJudgements += 2; // Head and Tail
                        double tickTime = note.time + 100;
                        while (tickTime < note.time + note.duration)
                        {
                            totalJudgements++;
                            tickTime += 100;
                        }
                    }
                    else
                    {
                        totalJudgements += 1; // Tap
                    }
                }
                JudgementManager.Instance.Init(totalJudgements);
            }

            if (NoteController.Instance != null)
            {
                NoteController.Instance.InitNotes(chartData.notes);
            }

            // 3. Load Audio Async and Start Play
            if (AudioManager.Instance != null)
            {
                AudioManager.Instance.LoadBGMAsync(selected.audioPath, () =>
                {
                    Debug.Log("Audio loaded, starting play with countdown!");
                    if (PlayManager.Instance != null)
                    {
                        PlayManager.Instance.StartPlay(chartData, selected);
                    }
                });
            }
            else
            {
                Debug.LogError("AudioManager not found!");
            }
        }
    }
}
