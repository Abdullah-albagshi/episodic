import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../lib/haptics';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(active: IconName, inactive: IconName) {
	return ({ color, focused }: { color: string; focused: boolean }) => (
		<Ionicons name={focused ? active : inactive} size={24} color={color} />
	);
}

export default function TabsLayout() {
	const { t } = useTranslation();
	const insets = useSafeAreaInsets();
	const bottomPad = insets.bottom > 0 ? Math.max(insets.bottom - 14, 8) : 6;

	return (
		<Tabs
			screenListeners={{
				tabPress: () => haptic('selection'),
			}}
			screenOptions={{
				headerShown: false,
				tabBarStyle: {
					backgroundColor: '#0e0e15',
					borderTopColor: 'rgba(255,255,255,0.06)',
					// The home-indicator area only needs ~20px clear; using the full
					// inset left a visible gap under the labels in the installed app.
					height: 56 + bottomPad,
					paddingBottom: bottomPad,
				},
				tabBarLabelStyle: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
				tabBarActiveTintColor: '#a48bff',
				tabBarInactiveTintColor: '#6f6f88',
				sceneStyle: { backgroundColor: '#0b0b12' },
				// Cross-screen animation runs on JS on the web; keep it native-only.
				animation: Platform.OS === 'web' ? 'none' : 'shift',
			}}
		>
			<Tabs.Screen
				name='index'
				options={{
					title: t('tabs.home'),
					tabBarIcon: tabIcon('home', 'home-outline'),
				}}
			/>
			<Tabs.Screen
				name='upcoming'
				options={{
					title: t('tabs.upcoming'),
					tabBarIcon: tabIcon('calendar', 'calendar-outline'),
				}}
			/>
			<Tabs.Screen
				name='search'
				options={{
					title: t('tabs.search'),
					tabBarIcon: tabIcon('search', 'search-outline'),
				}}
			/>
			<Tabs.Screen
				name='library'
				options={{
					title: t('tabs.library'),
					tabBarIcon: tabIcon('albums', 'albums-outline'),
				}}
			/>

			<Tabs.Screen
				name='profile'
				options={{
					title: t('tabs.you'),
					tabBarIcon: tabIcon('person-circle', 'person-circle-outline'),
				}}
			/>
			<Tabs.Screen
				name='settings'
				options={{
					href: null,
				}}
			/>
		</Tabs>
	);
}
