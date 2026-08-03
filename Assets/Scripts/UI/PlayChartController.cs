using UnityEngine;
using System.Collections.Generic;
using AuroraRhythm.Core;
using AuroraRhythm.Models;

namespace AuroraRhythm.UI
{
    public class PlayChartController : MonoBehaviour
    {
        private void OnEnable()
        {
            RefreshList();
        }

        public void RefreshList()
        {
            var charts = UserSettingsManager.Instance.Settings.registeredCharts;
            Debug.Log($"Refreshing Play Chart List. Found {charts.Count} charts.");

            // In a real UGUI setup, we would instantiate Prefabs into a ScrollView Content transform here.
            foreach(var chart in charts)
            {
                Debug.Log($"Chart Available: {chart.chartPath} (Offset: {chart.offsetMs}ms, Vol: {chart.volume})");
            }
        }

        public void OnClickPlaySelected(RegisteredChart chart)
        {
            if (chart != null)
            {
                Debug.Log($"Loading gameplay for chart: {chart.chartPath}");
                // Load Scene logic here
            }
        }
    }
}
