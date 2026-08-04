using UnityEngine;
using TMPro;

namespace AuroraRhythm.UI
{
    [RequireComponent(typeof(TMP_Text))]
    public class MarqueeText : MonoBehaviour
    {
        public float scrollSpeed = 50f;
        public float delayBeforeScroll = 2f;

        private TMP_Text _text;
        private RectTransform _textRect;
        private float _textWidth;
        private float _maskWidth;
        private enum MarqueeState { IdleAtStart, Scrolling, IdleAtEnd }
        private MarqueeState _state = MarqueeState.IdleAtStart;
        private float _timer = 0f;
        private float _scrollPos = 0f;

        private void Awake()
        {
            _text = GetComponent<TMP_Text>();
            _textRect = _text.rectTransform;
        }

        private void OnEnable()
        {
            ResetScroll();
        }

        public void ResetScroll()
        {
            if (_textRect == null) return;
            
            _state = MarqueeState.IdleAtStart;
            _timer = 0f;
            _scrollPos = 0f;
            _text.margin = Vector4.zero;
            
            _text.enableWordWrapping = false;
            // Use TMP's built-in masking so we don't need a parent RectMask2D
            _text.overflowMode = TextOverflowModes.Masking; 
            
            _text.ForceMeshUpdate();
            _textWidth = _text.preferredWidth;
            _maskWidth = _textRect.rect.width; // The TMP's own width acts as the mask
        }

        private void Update()
        {
            if (_textWidth > _maskWidth)
            {
                switch (_state)
                {
                    case MarqueeState.IdleAtStart:
                        _timer += Time.deltaTime;
                        if (_timer >= delayBeforeScroll)
                        {
                            _state = MarqueeState.Scrolling;
                        }
                        break;

                    case MarqueeState.Scrolling:
                        float maxScroll = _textWidth - _maskWidth;
                        _scrollPos += scrollSpeed * Time.deltaTime;
                        
                        if (_scrollPos >= maxScroll)
                        {
                            _scrollPos = maxScroll;
                            _state = MarqueeState.IdleAtEnd;
                            _timer = 0f;
                        }
                        
                        // Shift the text rendering to the left using margin, and push the right margin out so it doesn't squish
                        _text.margin = new Vector4(-_scrollPos, 0, -_scrollPos, 0);
                        break;

                    case MarqueeState.IdleAtEnd:
                        _timer += Time.deltaTime;
                        if (_timer >= delayBeforeScroll)
                        {
                            _scrollPos = 0f;
                            _text.margin = Vector4.zero;
                            _state = MarqueeState.IdleAtStart;
                            _timer = 0f;
                        }
                        break;
                }
            }
        }
    }
}
