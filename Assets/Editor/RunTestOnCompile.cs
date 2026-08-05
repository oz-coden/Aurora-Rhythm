using UnityEditor;
using UnityEngine;
using AuroraRhythm.Models;
using System.IO;

[InitializeOnLoad]
public class RunTestOnCompile {
    static RunTestOnCompile() {
        string path = "test_chart.arc";
        if (!File.Exists(path)) {
            Debug.Log($"[JSON_TEST_RESULT] File not found: {path}");
            return;
        }
        string json = File.ReadAllText(path);
        ChartData chartData = JsonUtility.FromJson<ChartData>(json);
        if (chartData.laneColorEvents != null) {
            Debug.Log($"[JSON_TEST_RESULT] laneColorEvents count: {chartData.laneColorEvents.Count}");
            if (chartData.laneColorEvents.Count == 0) {
                 Debug.Log($"[JSON_TEST_RESULT] RAW JSON snippet: {json.Substring(json.IndexOf(\"laneColor\"), 150)}");
            }
        } else {
            Debug.Log("[JSON_TEST_RESULT] laneColorEvents is null");
        }
    }
}
