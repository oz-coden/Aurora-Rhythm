using UnityEngine;
using AuroraRhythm.Models;
using System.Security.Cryptography;
using System.Text;

namespace AuroraRhythm.Core
{
    public static class ChartSerializer
    {
        public static ChartData LoadChart(string jsonContent, out bool hashMismatched)
        {
            hashMismatched = false;
            
            ChartData chart = JsonUtility.FromJson<ChartData>(jsonContent);
            
            if (chart == null)
            {
                Debug.LogError("Failed to parse chart JSON.");
                return null;
            }

            string expectedHash = chart.hash;
            string currentHash = CalculateHash(chart);
            
            if (string.IsNullOrEmpty(expectedHash) || expectedHash != currentHash)
            {
                Debug.LogWarning("Chart hash mismatch or missing! Recalculating difficulty and hash.");
                chart.difficulty = DifficultyCalculator.CalculateDifficulty(chart);
                chart.hash = CalculateHash(chart);
                hashMismatched = true;
            }

            return chart;
        }

        public static string SerializeChart(ChartData chart)
        {
            // Ensure hash is up to date before serializing
            chart.difficulty = DifficultyCalculator.CalculateDifficulty(chart);
            chart.hash = CalculateHash(chart);
            
            return JsonUtility.ToJson(chart, true); // pretty print
        }

        public static string CalculateHash(ChartData chart)
        {
            string tempHash = chart.hash;
            chart.hash = ""; // Clear hash for deterministic hashing
            
            // Serialize without hash
            string dataToHash = JsonUtility.ToJson(chart);
            
            // Restore hash
            chart.hash = tempHash;

            using (MD5 md5 = MD5.Create())
            {
                byte[] inputBytes = Encoding.UTF8.GetBytes(dataToHash);
                byte[] hashBytes = md5.ComputeHash(inputBytes);
                
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < hashBytes.Length; i++)
                {
                    sb.Append(hashBytes[i].ToString("X2"));
                }
                return sb.ToString();
            }
        }
    }
}
