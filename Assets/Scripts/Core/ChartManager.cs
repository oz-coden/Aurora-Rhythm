using UnityEngine;
using AuroraRhythm.Models;
using System.IO;

namespace AuroraRhythm.Core
{
    public class ChartManager : MonoBehaviour
    {
        public static ChartManager Instance { get; private set; }

        public ChartData CurrentChart { get; private set; }
        public string CurrentChartPath { get; private set; }

        private void Awake()
        {
            if (Instance == null)
            {
                Instance = this;
                DontDestroyOnLoad(gameObject);
            }
            else
            {
                Destroy(gameObject);
            }
        }

        public bool LoadChartFromFile(string filePath)
        {
            if (string.IsNullOrEmpty(filePath) || !File.Exists(filePath))
            {
                Debug.LogError($"Chart file not found: {filePath}");
                return false;
            }

            string jsonContent = File.ReadAllText(filePath);
            CurrentChart = ChartSerializer.LoadChart(jsonContent, out bool hashMismatched);
            CurrentChartPath = filePath;

            if (CurrentChart != null && hashMismatched)
            {
                // If hash was mismatched, we save the fixed chart back to the file
                SaveChartToFile(CurrentChart, filePath);
                Debug.Log("Chart hash was mismatched. File has been updated with correct hash and difficulty.");
            }

            return CurrentChart != null;
        }

        public void SaveChartToFile(ChartData chart, string filePath)
        {
            string jsonContent = ChartSerializer.SerializeChart(chart);
            File.WriteAllText(filePath, jsonContent);
        }
        
        // For testing/UI invocation
        public void OpenChartFileDialog()
        {
            string path = Utils.WindowsFileBrowser.OpenFile("Select Chart File", "Aurora Rhythm Chart", "ars");
            if (!string.IsNullOrEmpty(path))
            {
                Debug.Log($"Selected Chart: {path}");
                LoadChartFromFile(path);
            }
        }
    }
}
