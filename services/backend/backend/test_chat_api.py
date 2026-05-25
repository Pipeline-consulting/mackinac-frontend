import requests
import json
from datetime import datetime

# API base URL
BASE_URL = "http://localhost:8000"

def test_chat_api():
    """Test the chat API endpoint."""
    
    # Test data
    chat_request = {
        "user_id": "test_user_123",
        "query": "What are the water regulations in Michigan?"
    }
    
    print("Testing Chat API...")
    print(f"Request: {json.dumps(chat_request, indent=2)}")
    
    try:
        # Make POST request to chat endpoint
        response = requests.post(
            f"{BASE_URL}/chat",
            json=chat_request,
            headers={"Content-Type": "application/json"}
        )
        
        if response.status_code == 200:
            chat_response = response.json()
            print(f"\nResponse Status: {response.status_code}")
            print(f"Conversation ID: {chat_response['conversation_id']}")
            print(f"Response: {chat_response['response']}")
            print(f"Number of sources: {len(chat_response['sources'])}")
            print(f"Timestamp: {chat_response['timestamp']}")
            
            # Print sources
            print("\nSources:")
            for i, source in enumerate(chat_response['sources'], 1):
                print(f"  {i}. ID: {source['id']} (Score: {source['score']:.4f})")
                if 'metadata' in source and 'title' in source['metadata']:
                    print(f"     Title: {source['metadata']['title']}")
            
            return chat_response['conversation_id']
        else:
            print(f"Error: {response.status_code}")
            print(f"Response: {response.text}")
            return None
            
    except requests.exceptions.ConnectionError:
        print("Error: Could not connect to the API. Make sure the server is running.")
        return None
    except Exception as e:
        print(f"Error: {e}")
        return None

def test_conversation_continuation(conversation_id):
    """Test continuing a conversation."""
    
    if not conversation_id:
        print("No conversation ID available for continuation test.")
        return
    
    print(f"\n{'='*50}")
    print("Testing Conversation Continuation...")
    
    # Follow-up question
    follow_up_request = {
        "user_id": "test_user_123",
        "query": "Can you provide more details about enforcement?",
        "conversation_id": conversation_id
    }
    
    print(f"Follow-up Request: {json.dumps(follow_up_request, indent=2)}")
    
    try:
        response = requests.post(
            f"{BASE_URL}/chat",
            json=follow_up_request,
            headers={"Content-Type": "application/json"}
        )
        
        if response.status_code == 200:
            chat_response = response.json()
            print(f"\nFollow-up Response Status: {response.status_code}")
            print(f"Response: {chat_response['response']}")
            print(f"Number of sources: {len(chat_response['sources'])}")
        else:
            print(f"Error: {response.status_code}")
            print(f"Response: {response.text}")
            
    except Exception as e:
        print(f"Error: {e}")

def test_get_conversations():
    """Test getting user conversations."""
    
    print(f"\n{'='*50}")
    print("Testing Get User Conversations...")
    
    try:
        response = requests.get(f"{BASE_URL}/conversations/test_user_123")
        
        if response.status_code == 200:
            conversations = response.json()
            print(f"User conversations: {json.dumps(conversations, indent=2, default=str)}")
        else:
            print(f"Error: {response.status_code}")
            print(f"Response: {response.text}")
            
    except Exception as e:
        print(f"Error: {e}")

def test_health_check():
    """Test the health check endpoint."""
    
    print("Testing Health Check...")
    
    try:
        response = requests.get(f"{BASE_URL}/")
        
        if response.status_code == 200:
            print(f"Health Check: {response.json()}")
        else:
            print(f"Health Check Error: {response.status_code}")
            
    except requests.exceptions.ConnectionError:
        print("Error: Could not connect to the API. Make sure the server is running.")
        return False
    except Exception as e:
        print(f"Health Check Error: {e}")
        return False
    
    return True

if __name__ == "__main__":
    print("Mackinac Research API Test Script")
    print("="*50)
    
    # Test health check first
    if not test_health_check():
        print("API is not running. Please start the server first.")
        exit(1)
    
    print(f"\n{'='*50}")
    
    # Test chat functionality
    conversation_id = test_chat_api()
    
    # Test conversation continuation
    test_conversation_continuation(conversation_id)
    
    # Test getting conversations
    test_get_conversations()
    
    print(f"\n{'='*50}")
    print("Test completed!") 