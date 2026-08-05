using UnityEngine;

namespace AuroraRhythm.Game
{
    public class InputController : MonoBehaviour
    {
        public static InputController Instance { get; private set; }

        // true if the lane is currently being held down (0=Aurora, 1-6=Main)
        private bool[] _laneHoldState = new bool[7];
        
        // Fallback for testing without explicit action mapping setup
        private KeyCode[] _defaultKeys = {
            KeyCode.Space, // Lane 0 (Aurora)
            KeyCode.S,     // Lane 1
            KeyCode.D,     // Lane 2
            KeyCode.F,     // Lane 3
            KeyCode.J,     // Lane 4
            KeyCode.K,     // Lane 5
            KeyCode.L      // Lane 6
        };

        private void Awake()
        {
            Instance = this;
        }

        private void Update()
        {
            // Note: This is using legacy input for rapid testing.
            // Real implementation will hook into the Unity New Input System events from UserSettings mappings.
            for (int i = 0; i < 7; i++)
            {
                bool isKeyDown = Input.GetKeyDown(_defaultKeys[i]);
                bool isKeyUp = Input.GetKeyUp(_defaultKeys[i]);

                // Also allow LeftShift and RightShift for Lane 0 (Aurora)
                if (i == 0)
                {
                    isKeyDown = isKeyDown || Input.GetKeyDown(KeyCode.LeftShift) || Input.GetKeyDown(KeyCode.RightShift);
                    isKeyUp = isKeyUp || Input.GetKeyUp(KeyCode.LeftShift) || Input.GetKeyUp(KeyCode.RightShift);
                }

                if (isKeyDown)
                {
                    _laneHoldState[i] = true;
                    HandleLaneTap(i);
                }
                
                if (isKeyUp)
                {
                    _laneHoldState[i] = false;
                    HandleLaneRelease(i);
                }
            }
        }

        private void HandleLaneTap(int laneIndex)
        {
            if (PlayManager.Instance != null && PlayManager.Instance.IsPlaying)
            {
                // Dispatch tap to note logic
                if (NoteController.Instance != null)
                {
                    NoteController.Instance.OnLaneTap(laneIndex, PlayManager.Instance.CurrentTimeMs);
                }
            }
        }

        private void HandleLaneRelease(int laneIndex)
        {
            if (PlayManager.Instance != null && PlayManager.Instance.IsPlaying)
            {
                if (NoteController.Instance != null)
                {
                    NoteController.Instance.OnLaneRelease(laneIndex, PlayManager.Instance.CurrentTimeMs);
                }
            }
        }

        public bool IsLaneHeld(int laneIndex)
        {
            if (laneIndex < 0 || laneIndex >= 7) return false;
            return _laneHoldState[laneIndex];
        }
    }
}
