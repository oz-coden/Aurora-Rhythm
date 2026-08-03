using UnityEngine;
using AuroraRhythm.Core;
using AuroraRhythm.Models;

namespace AuroraRhythm.UI
{
    public class AddChartController : MonoBehaviour
    {
        private RegisteredChart _pendingChart;

        public void OnClickSelectChart()
        {
            string path = Utils.WindowsFileBrowser.OpenFile("Select Chart", "Aurora Chart", "ars");
            if (!string.IsNullOrEmpty(path))
            {
                if (_pendingChart == null) _pendingChart = new RegisteredChart();
                _pendingChart.chartPath = path;
                Debug.Log($"Selected Chart: {path}");
            }
        }

        public void OnClickSelectAudio()
        {
            string path = Utils.WindowsFileBrowser.OpenFile("Select Audio", "Audio Files", "mp3\0*.wav\0*.ogg");
            if (!string.IsNullOrEmpty(path))
            {
                if (_pendingChart == null) _pendingChart = new RegisteredChart();
                _pendingChart.audioPath = path;
                Debug.Log($"Selected Audio: {path}");
            }
        }

        public void OnOffsetChanged(string value)
        {
            if (_pendingChart != null && int.TryParse(value, out int offset))
            {
                _pendingChart.offsetMs = offset;
            }
        }

        public void OnVolumeChanged(float value)
        {
            if (_pendingChart != null)
            {
                _pendingChart.volume = value;
            }
        }

        public void OnClickSave()
        {
            if (_pendingChart != null && !string.IsNullOrEmpty(_pendingChart.chartPath))
            {
                UserSettingsManager.Instance.AddOrUpdateChart(_pendingChart);
                Debug.Log("Chart Saved to Registered List!");
                UIManager.Instance.ShowTitleScreen();
            }
            else
            {
                Debug.LogWarning("No chart selected to save!");
            }
        }

        public void OnClickPlay()
        {
            if (_pendingChart != null && !string.IsNullOrEmpty(_pendingChart.chartPath))
            {
                UserSettingsManager.Instance.AddOrUpdateChart(_pendingChart);
                Debug.Log("Transitioning to Gameplay with " + _pendingChart.chartPath);
                
                // In a real implementation, you would load the Scene containing PlayManager
                // SceneManager.LoadScene("PlayScene");
            }
        }
    }
}
