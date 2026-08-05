using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.Controls;

namespace AuroraRhythm.Game
{
    public class InputController : MonoBehaviour
    {
        public static InputController Instance { get; private set; }

        // true if the lane is currently being held down (0=Aurora, 1-6=Main)
        private bool[] _laneHoldState = new bool[7];
        
        private void Awake()
        {
            Instance = this;
        }

        private void Update()
        {
            if (Keyboard.current == null) return;

            // Fallback for testing without explicit action mapping setup
            KeyControl[] _defaultKeys = {
                Keyboard.current.spaceKey, // Lane 0 (Aurora)
                Keyboard.current.sKey,     // Lane 1
                Keyboard.current.dKey,     // Lane 2
                Keyboard.current.fKey,     // Lane 3
                Keyboard.current.jKey,     // Lane 4
                Keyboard.current.kKey,     // Lane 5
                Keyboard.current.lKey      // Lane 6
            };

            for (int i = 0; i < 7; i++)
            {
                bool isKeyDown = _defaultKeys[i].wasPressedThisFrame;
                bool isKeyUp = _defaultKeys[i].wasReleasedThisFrame;

                // Also allow LeftShift and RightShift for Lane 0 (Aurora)
                if (i == 0)
                {
                    isKeyDown = isKeyDown || Keyboard.current.leftShiftKey.wasPressedThisFrame || Keyboard.current.rightShiftKey.wasPressedThisFrame;
                    isKeyUp = isKeyUp || Keyboard.current.leftShiftKey.wasReleasedThisFrame || Keyboard.current.rightShiftKey.wasReleasedThisFrame;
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
