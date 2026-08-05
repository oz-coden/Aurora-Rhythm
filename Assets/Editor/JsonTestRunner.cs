using UnityEditor;
using UnityEngine;
using AuroraRhythm.Models;
using System.IO;

public static class JsonTestRunner {
    public static void RunTest() {
        string path = "test_chart.arc";
        if (!File.Exists(path)) {
            Debug.Log($"[JSON_TEST_RESULT] File not found: {path}");
            return;
        }
        string json = File.ReadAllText(path);
        ChartData chartData = JsonUtility.FromJson<ChartData>(json);
        if (chartData.laneColorEvents != null) {
            Debug.Log($"[JSON_TEST_RESULT] laneColorEvents count: {chartData.laneColorEvents.Count}");
        } else {
            Debug.Log("[JSON_TEST_RESULT] laneColorEvents is null");
        }
    }
}
