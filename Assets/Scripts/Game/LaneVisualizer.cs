using UnityEngine;

namespace AuroraRhythm.Game
{
    public class LaneVisualizer : MonoBehaviour
    {
        [Header("Settings")]
        public float TargetHitY = 0f;
        public float LaneWidth = 1.5f;
        public int NumberOfLanes = 8; // 0 to 7 visually (Aurora Left, 1-6, Aurora Right)
        
        [Header("Appearance")]
        public Color LineColor = new Color(1f, 1f, 1f, 0.3f);
        public float LineThickness = 0.05f;
        public Color JudgementLineColor = new Color(1f, 0.2f, 0.4f, 0.8f);
        public float JudgementLineThickness = 0.1f;

        [Header("Length")]
        public float VisualLength = 50f; // How far up the lanes extend

        private MeshRenderer _leftAuroraBg;
        private MeshRenderer _rightAuroraBg;

        private void Start()
        {
            DrawLanes();
            DrawJudgementLine();
            DrawAuroraBackgrounds();
        }

        private void DrawLanes()
        {
            // Center is between lane 3 and 4 (index 3.5)
            float centerOffset = 3.5f;

            // We need 9 lines to border 8 lanes (from index 0 to 8)
            for (int i = 0; i <= NumberOfLanes; i++)
            {
                // Calculate X position for the border
                // Left edge of lane i is at (i - 0.5)
                // Left edge of lane 0 is at -0.5. 
                // X = ((i - 0.5) - centerOffset) * LaneWidth
                float borderX = ((i - 0.5f) - centerOffset) * LaneWidth;

                GameObject lineObj = new GameObject($"LaneLine_{i}");
                lineObj.transform.SetParent(transform);
                
                LineRenderer lr = lineObj.AddComponent<LineRenderer>();
                lr.material = new Material(Shader.Find("Sprites/Default"));
                lr.startColor = LineColor;
                lr.endColor = new Color(LineColor.r, LineColor.g, LineColor.b, 0f); // Fade out at the top
                lr.startWidth = LineThickness;
                lr.endWidth = LineThickness;
                lr.positionCount = 2;
                lr.useWorldSpace = false;
                
                lr.SetPosition(0, new Vector3(borderX, TargetHitY - 2f, 0f)); // Slight extension below judgement line
                lr.SetPosition(1, new Vector3(borderX, TargetHitY + VisualLength, 0f));
            }
        }

        private void DrawJudgementLine()
        {
            float centerOffset = 3.5f;
            float startX = (-0.5f - centerOffset) * LaneWidth; // Left edge of lane 0
            float endX = ((NumberOfLanes - 0.5f) - centerOffset) * LaneWidth; // Right edge of lane 7

            GameObject lineObj = new GameObject("JudgementLine");
            lineObj.transform.SetParent(transform);
            
            LineRenderer lr = lineObj.AddComponent<LineRenderer>();
            lr.material = new Material(Shader.Find("Sprites/Default"));
            lr.startColor = JudgementLineColor;
            lr.endColor = JudgementLineColor;
            lr.startWidth = JudgementLineThickness;
            lr.endWidth = JudgementLineThickness;
            lr.positionCount = 2;
            lr.useWorldSpace = false;
            
            lr.SetPosition(0, new Vector3(startX, TargetHitY, 0f));
            lr.SetPosition(1, new Vector3(endX, TargetHitY, 0f));
        }

        private void DrawAuroraBackgrounds()
        {
            float centerOffset = 3.5f;
            
            // Left Aurora Lane (0)
            float leftAuroraX = (0 - centerOffset) * LaneWidth;
            _leftAuroraBg = CreateLaneBackground("LeftAuroraBg", leftAuroraX);
            
            // Right Aurora Lane (7)
            float rightAuroraX = (7 - centerOffset) * LaneWidth;
            _rightAuroraBg = CreateLaneBackground("RightAuroraBg", rightAuroraX);
        }

        private MeshRenderer CreateLaneBackground(string name, float xPos)
        {
            GameObject bgObj = GameObject.CreatePrimitive(PrimitiveType.Quad);
            bgObj.name = name;
            bgObj.transform.SetParent(transform);
            
            // Remove collider
            Destroy(bgObj.GetComponent<Collider>());
            
            // Position: Centered on the lane, starting from TargetHitY - 2 up to TargetHitY + VisualLength
            float totalLength = VisualLength + 2f;
            float centerY = TargetHitY - 2f + (totalLength / 2f);
            
            bgObj.transform.localPosition = new Vector3(xPos, centerY, 0.1f); // Push slightly back so it doesn't z-fight lines
            bgObj.transform.localScale = new Vector3(LaneWidth, totalLength, 1f);
            
            MeshRenderer mr = bgObj.GetComponent<MeshRenderer>();
            Material mat = new Material(Shader.Find("Sprites/Default"));
            mat.color = new Color(0, 0, 0, 0); // Transparent by default
            mr.material = mat;
            
            return mr;
        }

        private void Update()
        {
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying || PlayManager.Instance.CurrentChart == null) return;
            
            var events = PlayManager.Instance.CurrentChart.laneColorEvents;
            if (events == null || events.Count == 0) return;

            double currentTime = PlayManager.Instance.CurrentTimeMs;
            
            // Find current and next event
            Models.LaneColorEvent currentEvent = null;
            Models.LaneColorEvent nextEvent = null;
            
            for (int i = 0; i < events.Count; i++)
            {
                if (events[i].time <= currentTime)
                {
                    currentEvent = events[i];
                    if (i + 1 < events.Count)
                    {
                        nextEvent = events[i + 1];
                    }
                    else
                    {
                        nextEvent = null;
                    }
                }
                else
                {
                    break;
                }
            }

            Color targetColor = new Color(0, 0, 0, 0);
            if (currentEvent != null)
            {
                ColorUtility.TryParseHtmlString(currentEvent.color, out targetColor);
                
                if (nextEvent != null && currentTime < nextEvent.time)
                {
                    Color nextColor = targetColor;
                    if (ColorUtility.TryParseHtmlString(nextEvent.color, out nextColor))
                    {
                        float t = (float)((currentTime - currentEvent.time) / (nextEvent.time - currentEvent.time));
                        targetColor = Color.Lerp(targetColor, nextColor, t);
                    }
                }
            }

            if (_leftAuroraBg != null) _leftAuroraBg.material.color = targetColor;
            if (_rightAuroraBg != null) _rightAuroraBg.material.color = targetColor;
        }
    }
}
