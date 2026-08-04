using UnityEngine;
using TMPro;

namespace AuroraRhythm.UI
{
    [RequireComponent(typeof(TMP_Text))]
    public class MarqueeText : MonoBehaviour
    {
        public float scrollSpeed = 50f;
        public float delayBeforeScroll = 2f;
        public RectTransform maskRect; // The mask bounds

        private TMP_Text _text;
        private RectTransform _textRect;
        private float _textWidth;
        private float _maskWidth;
        private bool _isScrolling = false;
        private float _timer = 0f;
        private Vector2 _startPos;

        private void Awake()
        {
            _text = GetComponent<TMP_Text>();
            _textRect = _text.rectTransform;
            _startPos = _textRect.anchoredPosition;
        }

        private void OnEnable()
        {
            ResetScroll();
        }

        public void ResetScroll()
        {
            if (_textRect == null) return;
            _textRect.anchoredPosition = _startPos;
            _isScrolling = false;
            _timer = 0f;
            
            _text.ForceMeshUpdate();
            _textWidth = _text.preferredWidth;
            if (maskRect != null)
            {
                _maskWidth = maskRect.rect.width;
            }
        }

        private void Update()
        {
            if (maskRect == null) return;

            if (_textWidth > _maskWidth)
            {
                if (!_isScrolling)
                {
                    _timer += Time.deltaTime;
                    if (_timer >= delayBeforeScroll)
                    {
                        _isScrolling = true;
                    }
                }
                else
                {
                    float newX = _textRect.anchoredPosition.x - (scrollSpeed * Time.deltaTime);
                    
                    if (newX < -_textWidth)
                    {
                        newX = _maskWidth; 
                    }
                    
                    _textRect.anchoredPosition = new Vector2(newX, _textRect.anchoredPosition.y);
                }
            }
        }
    }
}
