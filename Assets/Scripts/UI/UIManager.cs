using UnityEngine;

namespace AuroraRhythm.UI
{
    public class UIManager : MonoBehaviour
    {
        public static UIManager Instance { get; private set; }

        public GameObject TitleScreen;
        public GameObject AddChartScreen;
        public GameObject PlayChartScreen;
        public GameObject SettingsScreen;

        private void Awake()
        {
            Instance = this;
            ShowTitleScreen();
        }

        public void HideAll()
        {
            if (TitleScreen) TitleScreen.SetActive(false);
            if (AddChartScreen) AddChartScreen.SetActive(false);
            if (PlayChartScreen) PlayChartScreen.SetActive(false);
            if (SettingsScreen) SettingsScreen.SetActive(false);
        }

        public void ShowTitleScreen()
        {
            HideAll();
            if (TitleScreen) TitleScreen.SetActive(true);
        }

        public void ShowAddChartScreen()
        {
            HideAll();
            if (AddChartScreen) AddChartScreen.SetActive(true);
        }

        public void ShowPlayChartScreen()
        {
            HideAll();
            if (PlayChartScreen) PlayChartScreen.SetActive(true);
            // Here you would tell PlayChartScreen to refresh its list from UserSettingsManager
        }

        public void ShowSettingsScreen()
        {
            HideAll();
            if (SettingsScreen) SettingsScreen.SetActive(true);
        }
    }
}
