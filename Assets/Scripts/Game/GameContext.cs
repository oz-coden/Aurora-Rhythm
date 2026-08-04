using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    /// <summary>
    /// Static context class to transfer data between Main Menu and Play scenes.
    /// </summary>
    public static class GameContext
    {
        public static RegisteredChart SelectedChart { get; set; }
    }
}
